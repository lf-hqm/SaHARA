export const RESUME_BUILDER_EN = {
  kicker: 'Résumé Builder',
  title: 'Reusable Graduate/Student Résumé',
  subtitle:
    'Automatically populated from your saved profile. Customise the template, layout, colours, typography, and sections with immediate live preview, then download a selectable-text PDF or print directly from your browser.',
  editProfileBtn: 'Edit Profile',
  downloadPdfBtn: 'Download PDF',
  downloadingPdfBtn: 'Generating PDF…',
  printBtn: 'Print Résumé',
  printHint:
    'Tip: Use Download PDF for a direct selectable-text file, or Print Résumé for your browser print dialog. Your selected paper size is applied to both.',
  selectorTitle: 'Choose a Résumé Template',
  selectorAria: 'Select a résumé template',
  selectedBadge: 'Selected',
  activeTemplateLabel: 'Active template:',
  layoutSingleLabel: 'Single column',
  layoutTwoColumnLabel: 'Two columns',
  loadingExtended: 'Loading your full profile details for the résumé preview…',
  extendedErrorTitle: 'Could not load extended profile details',
  extendedErrorBody:
    'Your work experience, projects, education history, links, or activities could not be loaded right now. Retry to ensure your résumé is complete before downloading or printing.',
  retryBtn: 'Retry Loading',
  printBlockedErrorHint:
    'Download PDF and Print Résumé are disabled and partial previews are excluded from export until required details load successfully.',
  printIncompleteTitle: 'Incomplete Résumé — Not Ready to Print',
  printIncompleteBody:
    'Your extended profile details (work experience, projects, education history, links, or activities) could not be loaded. Return to SaHARA, retry loading your full profile, and print again once complete.',
  printIncompleteLoadingBody:
    'Your full profile details are still loading in SaHARA. Wait for the preview to finish loading before printing.',
  printIncompleteReferencesBody:
    'The private professional references you selected to include could not be loaded or are still loading. Return to SaHARA to retry loading references, or switch to "References available upon request" or "Hidden" before printing.',
  showPartialPreviewBtn: 'Preview saved core details only',
  hidePartialPreviewBtn: 'Hide partial preview',
  partialPreviewBanner:
    'Incomplete preview — showing saved core profile details only because extended profile details failed to load. This partial preview is excluded from printing; retry above before printing.',
  emptyProfileTitle: 'Complete your profile to build your résumé',
  emptyProfileBody:
    'Add your name, education, skills, or projects in My Profile and they will appear here automatically across all eight templates.',
  goToProfileBtn: 'Go to My Profile',
  previewAria: 'Live résumé preview',
  referencesNotice:
    'Private professional references stay confidential unless you explicitly confirm showing details for this session.',
  brandingAttribution: 'Created with SaHARA',

  // Step 5E Customisation Panel & Persistence Controls
  customiserHeading: 'Customise Design & Content',
  customiserSubtitle:
    'Preview changes update immediately without altering your saved profile. Save Preferences to keep your design across sessions.',
  groupDesignTitle: 'Design Settings',
  groupContentTitle: 'Content & Section Order',
  groupReferencesBrandingTitle: 'References & Branding',

  // Step 5G Direct Downloadable PDF Status, Errors & Blocked Explanations
  downloadPdfInitiated:
    'PDF download initiated ({filename}). Check your browser downloads to open or save the file.',
  downloadPdfCancelledNotice:
    'The previous PDF export was cancelled because your résumé settings or references changed. Click Download PDF again to export your updated design.',
  downloadPdfErrorTitle: 'Could not generate your PDF résumé',
  downloadPdfErrorBody:
    'Your résumé could not be packaged as a PDF right now. Your profile data and current design preview are unchanged. You can retry the PDF download or use Print Résumé instead.',
  downloadPdfUnsupportedCharsBody:
    'Your résumé contains special characters ({chars}) that are outside the local PDF font set. Remove or replace those symbols to download a clean PDF, or use Print Résumé as an alternative.',
  retryDownloadPdfBtn: 'Retry Download',
  usePrintFallbackBtn: 'Use Print Résumé',
  pdfBlockedReasons: {
    extended_loading: 'Download PDF is waiting for your extended profile details to finish loading.',
    extended_error: 'Download PDF is disabled until your extended profile details load successfully.',
    preferences_loading: 'Download PDF is waiting for your saved résumé preferences to load.',
    preferences_error:
      'Download PDF is paused because your saved résumé preferences could not be loaded. Retry loading preferences first.',
    references_loading: 'Download PDF is waiting for your selected professional references to load.',
    references_error:
      'Download PDF is paused because selected professional references failed to load. Retry or change reference display mode.',
    empty_profile: 'Add details in My Profile before downloading or printing your résumé.',
    session_invalid: 'Your session is no longer active. Sign in again to download your résumé.',
  },

  // Persistence status & actions
  savePreferencesBtn: 'Save Preferences',
  savingPreferencesBtn: 'Saving…',
  discardChangesBtn: 'Discard Changes',
  resetDefaultsBtn: 'Reset to Template Defaults',
  retrySaveBtn: 'Retry Save',
  statusLoading: 'Loading preferences…',
  statusLoadError: 'Load failed — saving paused',
  statusConflict: 'Update conflict',
  statusDefault: 'Default design',
  statusSaved: 'Saved',
  statusUnsaved: 'Unsaved changes',
  statusSaving: 'Saving…',
  statusSaveFailed: 'Save failed',
  statusFutureVersion: 'Read-only compatibility mode',
  statusRecovered: 'Recovered defaults',
  saveSuccessAnnouncement: 'Résumé design preferences saved.',
  loadingPrefsNotice:
    'Retrieving your saved résumé design preferences… Editing and saving will unlock as soon as loading completes.',
  newerEditsPreservedNotice:
    'Your earlier design changes were saved, and newer edits made during saving were kept as unsaved changes.',
  unsavedDraftPrintNotice:
    'Downloading PDF or printing now will use your current preview design without saving your preferences. Click Save Preferences if you want to keep this design.',
  prefsLoadErrorTitle: 'Temporary fallback design — saved preferences could not be loaded',
  prefsLoadErrorBody:
    'Your saved résumé design preferences could not be retrieved right now. This preview is using temporary fallback defaults, and editing and saving are paused to protect your saved design from being overwritten.',
  retryLoadPrefsBtn: 'Retry Loading Preferences',
  prefsConflictTitle: 'Saved preferences were updated elsewhere',
  prefsConflictBody:
    'Your private résumé record changed in another session or profile update after you loaded this page. Your current unsaved draft changes have been preserved so nothing is lost. Reload the latest saved state before saving again.',
  conflictRefreshKeepDraftBtn: 'Reload Latest & Keep My Draft',
  conflictLoadLatestBtn: 'Load Latest Saved Design',
  conflictRefreshingBtn: 'Reloading latest…',
  conflictResolvedKeepDraftNotice:
    'Loaded the latest saved baseline from the server while keeping your current preview edits intact. Review your preview and click Save Preferences to save them.',
  futureVersionTitle: 'Saved preferences use a newer SaHARA format',
  futureVersionBody:
    'Your existing stored preferences use a newer schema version than this app supports. To protect your saved configuration, saving is disabled here and safe fallback settings are shown.',
  recoveredDefaultsNotice:
    'Some saved design settings could not be read and were safely restored to defaults in this preview. Save Preferences if you want to store the repaired configuration.',
  allSectionsHiddenTitle: 'All résumé content sections are currently hidden',
  allSectionsHiddenBody:
    'Your saved profile information is safe and has not been deleted. Re-enable at least one section with saved content to display it in your résumé.',

  // Design Controls
  colorThemeLabel: 'Colour Theme',
  colorThemeAria: 'Select a résumé colour theme',
  fontPresetLabel: 'Font Style',
  fontPresetAria: 'Select a résumé font style',
  pageSizeLabel: 'Paper Size',
  pageSizeAria: 'Select paper size',
  layoutLabel: 'Column Layout',
  layoutAria: 'Select column layout',
  docLanguageLabel: 'Résumé Document Language',
  docLanguageAria: 'Select résumé document language',
  docLanguageHint:
    'Changes document headings, dates, and labels independently from the website language. Your entered profile text is never auto-translated.',
  docLanguageEn: 'English',
  docLanguageBm: 'Bahasa Melayu',
  spacingLabel: 'Content Spacing',
  spacingAria: 'Select content spacing',

  // Colour themes (6 exact RESUME_COLOR_THEMES)
  colorThemes: {
    navy_teal: {
      name: 'Navy & Teal',
      desc: 'Deep navy headings with teal accents.',
    },
    classic_slate: {
      name: 'Classic Slate',
      desc: 'Restrained charcoal-slate editorial palette.',
    },
    forest_emerald: {
      name: 'Forest Emerald',
      desc: 'Dark forest green with emerald highlights.',
    },
    burgundy_ink: {
      name: 'Burgundy Ink',
      desc: 'Rich burgundy primary with muted rose accents.',
    },
    charcoal_mono: {
      name: 'Charcoal Mono',
      desc: 'Neutral dark charcoal and monochrome tones.',
    },
    royal_blue: {
      name: 'Royal Blue',
      desc: 'Corporate navy-blue with crisp blue accents.',
    },
  },

  // Font presets (5 exact RESUME_FONT_PRESETS — honest local/system stack descriptions)
  fontPresets: {
    inter_clean: {
      name: 'Clean Sans',
      desc: 'Modern geometric sans-serif using available local/bundled sans fonts.',
    },
    source_serif: {
      name: 'Editorial Serif',
      desc: 'Refined serif styling using local serif or Georgia fallback fonts.',
    },
    ibm_plex: {
      name: 'Technical Sans',
      desc: 'Structured sans-serif paired with crisp technical readability.',
    },
    georgia_classic: {
      name: 'Georgia Classic',
      desc: 'Traditional Georgia and Times serif typography for formal roles.',
    },
    system_sans: {
      name: 'System Sans',
      desc: 'Standard Arial / Helvetica system sans-serif for wide compatibility.',
    },
  },

  // Paper sizes
  pageSizes: {
    A4: {
      name: 'A4',
      dimensions: '210 × 297 mm',
    },
    Letter: {
      name: 'US Letter',
      dimensions: '215.9 × 279.4 mm',
    },
  },

  // Layout options
  layouts: {
    single_column: {
      name: 'Single Column',
      desc: 'Straightforward top-to-bottom reading flow.',
    },
    two_column: {
      name: 'Two Columns',
      desc: 'Places Skills, Languages, and Certifications in a side column.',
    },
  },
  twoColumnOrderNote:
    'In two-column layout, Skills, Languages, and Certifications appear in the side column while other sections stay in the main column. Moving sections preserves their relative order within their column.',

  // Spacing options
  spacings: {
    compact: {
      name: 'Compact',
      desc: 'Tighter spacing to fit more detail comfortably.',
    },
    standard: {
      name: 'Standard',
      desc: 'Balanced spacing for everyday readability.',
    },
    relaxed: {
      name: 'Relaxed',
      desc: 'More open vertical breathing room.',
    },
  },

  // ATS-Friendly restrictions
  atsBannerTitle: 'ATS-Friendly Safeguards Active',
  atsBannerBody:
    'ATS-Friendly enforces a single-column, neutral charcoal layout without branding to keep reading order clean for recruitment screening. It does not guarantee ATS outcomes.',
  atsLockedShort: 'Fixed for ATS-Friendly',

  // Section visibility & ordering
  sectionsHelp:
    'Toggle sections on or off without deleting your saved profile data, and use Up/Down buttons to adjust order. Empty sections stay hidden automatically.',
  sectionEmptyTag: 'No saved data',
  sectionVisibleLabel: 'Visible',
  sectionHiddenLabel: 'Hidden',
  sectionMoveUpAria: 'Move section up',
  sectionMoveDownAria: 'Move section down',
  resetOrderBtn: 'Reset Section Order',

  // Reference display modes & confirmation
  referenceModeLabel: 'Professional References Display',
  referenceModeAria: 'Select how professional references appear on your résumé',
  referenceModes: {
    upon_request: {
      name: 'Available Upon Request',
      desc: 'Shows a brief statement only. Private referee details are not loaded.',
    },
    hidden: {
      name: 'Hidden',
      desc: 'Omits the References section completely without loading referee details.',
    },
    show_details: {
      name: 'Include Referee Details',
      desc: 'Includes your consent-attested referees after confirmation for this session.',
    },
  },
  refSessionConfirmRequiredTitle: 'Confirmation required to display referee details',
  refSessionConfirmRequiredBody:
    'Your saved preference uses Include Referee Details, but private referee contact information stays hidden until you confirm again for this session. Preview currently shows "References available upon request."',
  refConfirmNowBtn: 'Review Warning & Confirm',
  refLoadingText: 'Loading your consent-attested professional references…',
  refErrorTitle: 'Could not load private professional references',
  refErrorBody:
    'Complete-résumé PDF download and printing are paused while Include Referee Details is selected and references could not be loaded. Retry, or switch to "Available Upon Request" or "Hidden" to export without referee details.',
  refRetryBtn: 'Retry Loading References',
  refSwitchUponRequestBtn: 'Use "Upon Request"',
  refNoEligibleTitle: 'No eligible consent-attested references available',
  refNoEligibleBody:
    'Add referees with confirmed permission in My Profile -> References to display them here. Preview is showing "References available upon request."',
  refPartialExcludedNotice:
    'One or more stored referees lack valid permission attestation or required contact details and were excluded from the résumé.',
  refSectionHiddenNote:
    'Enable the References section above to show references on your résumé.',
  refModalTitle: 'Confirm Showing Private Referee Contact Details',
  refModalIntro:
    'Before loading your private professional references into this résumé session, please review and acknowledge these privacy points:',
  refModalPoints: [
    'Your referees’ names, roles, organisations, emails, and phone numbers will appear in the résumé preview, downloaded PDF, and printed document.',
    'Anyone who receives your downloaded PDF, printed, or shared résumé will be able to see that contact information.',
    'Please confirm that each referee has permitted you to share their contact details on your résumé.',
    'Previously recorded permission in SaHARA is your own declaration, not independently verified consent from the referee.',
    'Removing a referee from your profile later cannot retract résumés you have already distributed.',
  ],
  refModalCancelBtn: 'Cancel',
  refModalConfirmBtn: 'I Understand — Show Details for This Session',

  // Optional SaHARA branding
  brandingLabel: 'Optional SaHARA Attribution',
  brandingToggleLabel: 'Show discreet "Created with SaHARA" footer on résumé',
  brandingHint:
    'Optional and off by default. Hidden automatically in ATS-Friendly.',

  // Reset confirmation modal
  resetModalTitle: 'Reset to Template Defaults?',
  resetModalBody:
    'This restores the default colour theme, font, layout, spacing, section order, and visibility for the selected template in your current preview. Your saved profile information and professional references will not be deleted. Save Preferences afterward to keep the reset.',
  resetModalCancelBtn: 'Cancel',
  resetModalConfirmBtn: 'Reset Preview to Defaults',

  // Navigation guard copy (used by GraduatePortal when leaving My Résumé with unsaved design changes)
  navGuardResumeTitle: 'Unsaved résumé design changes',
  navGuardResumeBody:
    'You have unsaved changes to your résumé design preferences. Save them before leaving, stay to keep editing, or discard them.',
  navGuardResumeStayBtn: 'Stay and Continue Editing',
  navGuardResumeSaveContinueBtn: 'Save Preferences & Continue',
  navGuardResumeDiscardContinueBtn: 'Discard Preference Changes & Continue',

  // Template metadata (8 exact templates)
  templates: {
    ats_friendly: {
      name: 'ATS-Friendly',
      shortDesc: 'Strict single-column plain layout built for automated recruitment screening.',
      context: 'Best for online job portals, corporate career sites, and ATS applications.',
    },
    classic: {
      name: 'Classic',
      shortDesc: 'Traditional serif typography with centred header and clean horizontal rules.',
      context: 'Best for formal institutions, government-linked bodies, and academic roles.',
    },
    modern: {
      name: 'Modern',
      shortDesc: 'Contemporary two-column structure separating contact and skills from core history.',
      context: 'Best for private-sector companies, startups, and multidisciplinary roles.',
    },
    professional: {
      name: 'Professional',
      shortDesc: 'Structured corporate header banner with crisp section boundaries and high clarity.',
      context: 'Best for established employers, engineering firms, and corporate internships.',
    },
    executive: {
      name: 'Executive',
      shortDesc: 'Refined editorial hierarchy spotlighting headline, summary, and key achievements.',
      context: 'Best for leadership roles, experienced candidates, and high-impact profiles.',
    },
    creative: {
      name: 'Creative',
      shortDesc: 'Portfolio-forward layout highlighting selected projects and verified links.',
      context: 'Best for UI/UX, software portfolios, media, and project-driven applications.',
    },
    fresh_graduate: {
      name: 'Fresh Graduate',
      shortDesc: 'Education-first layout emphasising expected graduation, coursework, and projects.',
      context: 'Best for final-year students, fresh graduates, and internship applicants.',
    },
    stem_technical: {
      name: 'STEM / Technical',
      shortDesc: 'Technical layout prioritising tools, technical skills, and engineering projects.',
      context: 'Best for software, engineering, lab science, data, and TVET technical roles.',
    },
  },

  // Standard & template-contextual section headings (inside résumé document)
  sections: {
    summary: 'Professional Summary',
    executiveSummary: 'Executive Summary',
    careerProfile: 'Career Profile',
    education: 'Education',
    experience: 'Work Experience',
    internshipsAndExperience: 'Internships & Work Experience',
    projects: 'Projects',
    selectedProjects: 'Selected Projects',
    academicProjects: 'Academic & Practical Projects',
    technicalProjects: 'Technical Projects',
    skills: 'Skills',
    technicalSkills: 'Technical & Practical Skills',
    coreSkills: 'Core Skills',
    certifications: 'Certifications',
    activities_awards: 'Activities & Awards',
    relevantAchievements: 'Relevant Achievements & Leadership',
    leadershipActivities: 'Student Leadership & Activities',
    languages: 'Languages',
    references: 'References',
    contact: 'Contact',
    links: 'Links',
    portfolioLinks: 'Portfolio & Links',
  },

  // Document labels & formatting copy
  labels: {
    technicalSkills: 'Technical:',
    practicalSkills: 'Practical:',
    softSkills: 'Soft Skills:',
    cgpaPrefix: 'CGPA:',
    courseworkPrefix: 'Relevant Coursework:',
    honoursPrefix: 'Honours / Awards:',
    expectedGraduationPrefix: 'Expected Graduation:',
    expectedShortPrefix: 'Expected',
    graduatedShortPrefix: 'Class of',
    inProgress: 'In Progress',
    targetGraduationPrefix: 'Target Graduation:',
    present: 'Present',
    ongoing: 'Ongoing',
    noExpiry: 'No expiry',
    issuedPrefix: 'Issued',
    expiresPrefix: 'Expires',
    technologiesPrefix: 'Technologies:',
    rolePrefix: 'Role:',
    referencesUponRequest: 'References available upon request.',
    portfolioLabel: 'Portfolio',
    linkedinLabel: 'LinkedIn',
    githubLabel: 'GitHub',
    websiteLabel: 'Website',
    projectLinkLabel: 'Project Link',
    credentialLinkLabel: 'Verify Credential',
    currentStudentTag: 'Current Student',
  },

  // Work experience type labels
  workTypes: {
    internship: 'Internship',
    full_time: 'Full-Time',
    part_time: 'Part-Time',
    contract: 'Contract',
    freelance: 'Freelance',
    industrial_training: 'Industrial Training',
    apprenticeship: 'Apprenticeship',
  },

  // Project category labels
  projectCategories: {
    fyp: 'Final-Year Project',
    academic: 'Academic Project',
    personal: 'Personal Project',
    capstone: 'Capstone Project',
    hackathon: 'Hackathon',
    open_source: 'Open Source',
    industry: 'Industry Project',
    other: 'Project',
  },

  // Activity & award category labels
  activityCategories: {
    club: 'Club / Society',
    leadership: 'Leadership',
    competition: 'Competition',
    volunteering: 'Volunteering',
    award: 'Award',
    scholarship: 'Scholarship',
    publication: 'Publication',
    other: 'Activity',
  },

  monthsShort: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ],
} as const;

export const RESUME_BUILDER_BM = {
  kicker: 'Pembina Resume',
  title: 'Resume Graduan/Pelajar Boleh Guna Semula',
  subtitle:
    'Diisi secara automatik daripada profil tersimpan anda. Sesuaikan templat, susun atur, warna, tipografi, dan bahagian dengan pratonton langsung, kemudian muat turun fail PDF berteks boleh pilih atau cetak terus daripada pelayar anda.',
  editProfileBtn: 'Sunting Profil',
  downloadPdfBtn: 'Muat Turun PDF',
  downloadingPdfBtn: 'Menjana PDF…',
  printBtn: 'Cetak Résumé',
  printHint:
    'Tip: Gunakan Muat Turun PDF untuk fail PDF berteks boleh pilih secara terus, atau Cetak Résumé untuk dialog cetakan pelayar. Saiz kertas pilihan anda digunakan pada kedua-duanya.',
  selectorTitle: 'Pilih Templat Resume',
  selectorAria: 'Pilih templat resume',
  selectedBadge: 'Dipilih',
  activeTemplateLabel: 'Templat aktif:',
  layoutSingleLabel: 'Satu lajur',
  layoutTwoColumnLabel: 'Dua lajur',
  loadingExtended: 'Memuatkan butiran penuh profil anda untuk pratonton resume…',
  extendedErrorTitle: 'Tidak dapat memuatkan butiran profil lanjutan',
  extendedErrorBody:
    'Pengalaman kerja, projek, sejarah pendidikan, pautan, atau aktiviti anda tidak dapat dimuatkan buat masa ini. Cuba lagi supaya resume anda lengkap sebelum dimuat turun atau dicetak.',
  retryBtn: 'Cuba Muat Semula',
  printBlockedErrorHint:
    'Muat Turun PDF dan Cetak Résumé dinyahdayakan dan pratonton separa dikecualikan daripada eksport sehingga butiran yang diperlukan berjaya dimuatkan.',
  printIncompleteTitle: 'Resume Tidak Lengkap — Belum Sedia Dicetak',
  printIncompleteBody:
    'Butiran profil lanjutan anda (pengalaman kerja, projek, sejarah pendidikan, pautan, atau aktiviti) tidak dapat dimuatkan. Kembali ke SaHARA, cuba muat semula profil penuh anda, dan cetak semula apabila lengkap.',
  printIncompleteLoadingBody:
    'Butiran penuh profil anda masih dimuatkan dalam SaHARA. Sila tunggu pratonton selesai dimuatkan sebelum mencetak.',
  printIncompleteReferencesBody:
    'Rujukan profesional peribadi yang anda pilih untuk dipaparkan tidak dapat dimuatkan atau masih dimuatkan. Kembali ke SaHARA untuk cuba muat semula rujukan, atau tukar kepada "Tersedia Atas Permintaan" atau "Disembunyikan" sebelum mencetak.',
  showPartialPreviewBtn: 'Pratonton butiran teras tersimpan sahaja',
  hidePartialPreviewBtn: 'Sembunyikan pratonton separa',
  partialPreviewBanner:
    'Pratonton tidak lengkap — memaparkan butiran teras profil tersimpan sahaja kerana butiran profil lanjutan gagal dimuatkan. Pratonton separa ini dikecualikan daripada cetakan; sila cuba muat semula di atas sebelum mencetak.',
  emptyProfileTitle: 'Lengkapkan profil anda untuk membina resume',
  emptyProfileBody:
    'Tambah nama, pendidikan, kemahiran, atau projek anda di Profil Saya dan maklumat tersebut akan muncul di sini secara automatik dalam semua lapan templat.',
  goToProfileBtn: 'Ke Profil Saya',
  previewAria: 'Pratonton langsung resume',
  referencesNotice:
    'Rujukan profesional peribadi kekal sulit melainkan anda mengesahkan secara khusus untuk memaparkan butiran bagi sesi ini.',
  brandingAttribution: 'Dihasilkan dengan SaHARA',

  // Step 5E Customisation Panel & Persistence Controls
  customiserHeading: 'Sesuaikan Reka Bentuk & Kandungan',
  customiserSubtitle:
    'Perubahan pratonton dikemas kini serta-merta tanpa mengubah profil tersimpan anda. Simpan Pilihan untuk mengekalkan reka bentuk anda merentas sesi.',
  groupDesignTitle: 'Tetapan Reka Bentuk',
  groupContentTitle: 'Kandungan & Susunan Bahagian',
  groupReferencesBrandingTitle: 'Rujukan & Penjenamaan',

  // Step 5G Direct Downloadable PDF Status, Errors & Blocked Explanations
  downloadPdfInitiated:
    'Muat turun PDF telah dimulakan ({filename}). Semak senarai muat turun pelayar anda untuk membuka atau menyimpan fail tersebut.',
  downloadPdfCancelledNotice:
    'Eksport PDF terdahulu dibatalkan kerana tetapan atau rujukan resume anda telah berubah. Klik Muat Turun PDF semula untuk mengeksport reka bentuk terkini anda.',
  downloadPdfErrorTitle: 'Tidak dapat menjana fail PDF resume anda',
  downloadPdfErrorBody:
    'Resume anda tidak dapat dijana sebagai PDF buat masa ini. Data profil dan pratonton reka bentuk semasa anda kekal selamat. Anda boleh cuba muat turun PDF semula atau gunakan Cetak Résumé sebagai alternatif.',
  downloadPdfUnsupportedCharsBody:
    'Resume anda mengandungi aksara khas ({chars}) di luar liputan fon PDF tempatan. Padam atau gantikan simbol tersebut untuk memuat turun PDF yang kemas, atau gunakan Cetak Résumé sebagai alternatif.',
  retryDownloadPdfBtn: 'Cuba Muat Turun Semula',
  usePrintFallbackBtn: 'Guna Cetak Résumé',
  pdfBlockedReasons: {
    extended_loading: 'Muat Turun PDF sedang menunggu butiran profil lanjutan anda selesai dimuatkan.',
    extended_error: 'Muat Turun PDF dinyahdayakan sehingga butiran profil lanjutan anda berjaya dimuatkan.',
    preferences_loading: 'Muat Turun PDF sedang menunggu pilihan reka bentuk tersimpan anda dimuatkan.',
    preferences_error:
      'Muat Turun PDF dijeda kerana pilihan reka bentuk tersimpan anda tidak dapat dimuatkan. Cuba muat semula pilihan terlebih dahulu.',
    references_loading: 'Muat Turun PDF sedang menunggu rujukan profesional pilihan anda selesai dimuatkan.',
    references_error:
      'Muat Turun PDF dijeda kerana rujukan profesional pilihan gagal dimuatkan. Cuba muat semula atau tukar mod paparan rujukan.',
    empty_profile: 'Tambah butiran di Profil Saya sebelum memuat turun atau mencetak resume anda.',
    session_invalid: 'Sesi anda tidak lagi aktif. Log masuk semula untuk memuat turun resume anda.',
  },

  // Persistence status & actions
  savePreferencesBtn: 'Simpan Pilihan',
  savingPreferencesBtn: 'Menyimpan…',
  discardChangesBtn: 'Buang Perubahan',
  resetDefaultsBtn: 'Tetap Semula ke Lalai Templat',
  retrySaveBtn: 'Cuba Simpan Semula',
  statusLoading: 'Memuatkan pilihan…',
  statusLoadError: 'Gagal dimuatkan — simpanan dijeda',
  statusConflict: 'Konflik kemas kini',
  statusDefault: 'Reka bentuk lalai',
  statusSaved: 'Disimpan',
  statusUnsaved: 'Perubahan belum disimpan',
  statusSaving: 'Menyimpan…',
  statusSaveFailed: 'Gagal disimpan',
  statusFutureVersion: 'Mod keserasian baca sahaja',
  statusRecovered: 'Lalai dipulihkan',
  saveSuccessAnnouncement: 'Pilihan reka bentuk resume telah disimpan.',
  loadingPrefsNotice:
    'Mendapatkan pilihan reka bentuk resume tersimpan anda… Penyuntingan dan penyimpanan akan dibuka sebaik sahaja pemuatan selesai.',
  newerEditsPreservedNotice:
    'Perubahan reka bentuk terdahulu anda telah disimpan, dan suntingan baharu semasa penyimpanan dikekalkan sebagai perubahan belum disimpan.',
  unsavedDraftPrintNotice:
    'Muat turun PDF atau cetakan sekarang akan menggunakan pratonton reka bentuk semasa anda tanpa menyimpan pilihan. Klik Simpan Pilihan jika anda mahu mengekalkan reka bentuk ini.',
  prefsLoadErrorTitle: 'Reka bentuk sandaran sementara — pilihan tersimpan tidak dapat dimuatkan',
  prefsLoadErrorBody:
    'Pilihan reka bentuk resume tersimpan anda tidak dapat diperoleh buat masa ini. Pratonton ini menggunakan tetapan lalai sandaran sementara, dan penyuntingan serta penyimpanan dijeda bagi melindungi reka bentuk tersimpan anda daripada ditimpa.',
  retryLoadPrefsBtn: 'Cuba Muat Semula Pilihan',
  prefsConflictTitle: 'Pilihan tersimpan telah dikemas kini di tempat lain',
  prefsConflictBody:
    'Rekod resume peribadi anda telah berubah dalam sesi lain atau kemas kini profil selepas halaman ini dimuatkan. Perubahan draf anda yang belum disimpan telah dikekalkan supaya tiada data hilang. Muat semula keadaan tersimpan terkini sebelum menyimpan semula.',
  conflictRefreshKeepDraftBtn: 'Muat Semula Terkini & Kekalkan Draf Saya',
  conflictLoadLatestBtn: 'Muatkan Reka Bentuk Tersimpan Terkini',
  conflictRefreshingBtn: 'Memuat semula terkini…',
  conflictResolvedKeepDraftNotice:
    'Garis dasar tersimpan terkini dari pelayan telah dimuatkan sambil mengekalkan suntingan pratonton semasa anda. Semak pratonton anda dan klik Simpan Pilihan untuk menyimpannya.',
  futureVersionTitle: 'Pilihan tersimpan menggunakan format SaHARA lebih baharu',
  futureVersionBody:
    'Pilihan tersimpan anda menggunakan versi skema lebih baharu daripada yang disokong versi ini. Untuk melindungi konfigurasi anda, penyimpanan dinyahdayakan di sini dan tetapan sandaran selamat dipaparkan.',
  recoveredDefaultsNotice:
    'Sebahagian tetapan reka bentuk tersimpan tidak dapat dibaca dan telah dipulihkan ke nilai lalai dalam pratonton ini. Simpan Pilihan jika anda mahu menyimpan konfigurasi yang dibaiki.',
  allSectionsHiddenTitle: 'Semua bahagian kandungan resume sedang disembunyikan',
  allSectionsHiddenBody:
    'Maklumat profil tersimpan anda selamat dan tidak dipadamkan. Aktifkan semula sekurang-kurangnya satu bahagian yang mempunyai data tersimpan untuk memaparkannya dalam resume anda.',

  // Design Controls
  colorThemeLabel: 'Tema Warna',
  colorThemeAria: 'Pilih tema warna resume',
  fontPresetLabel: 'Gaya Fon',
  fontPresetAria: 'Pilih gaya fon resume',
  pageSizeLabel: 'Saiz Kertas',
  pageSizeAria: 'Pilih saiz kertas',
  layoutLabel: 'Susun Atur Lajur',
  layoutAria: 'Pilih susun atur lajur',
  docLanguageLabel: 'Bahasa Dokumen Resume',
  docLanguageAria: 'Pilih bahasa dokumen resume',
  docLanguageHint:
    'Menukar tajuk bahagian, tarikh, dan label dokumen secara bebas daripada bahasa laman web. Teks profil yang anda masukkan tidak diterjemah secara automatik.',
  docLanguageEn: 'English',
  docLanguageBm: 'Bahasa Melayu',
  spacingLabel: 'Jarak Kandungan',
  spacingAria: 'Pilih jarak kandungan',

  // Colour themes (6 exact RESUME_COLOR_THEMES)
  colorThemes: {
    navy_teal: {
      name: 'Biru Laut & Teal',
      desc: 'Tajuk biru laut gelap dengan aksen teal.',
    },
    classic_slate: {
      name: 'Batu Tulis Klasik',
      desc: 'Palet editorial arang-batu tulis yang kemas.',
    },
    forest_emerald: {
      name: 'Zamrud Rimba',
      desc: 'Hijau rimba gelap dengan sorotan zamrud.',
    },
    burgundy_ink: {
      name: 'Dakwat Burgundi',
      desc: 'Warna utama burgundi dengan aksen mawar lembut.',
    },
    charcoal_mono: {
      name: 'Arang Monokrom',
      desc: 'Tona arang neutral dan monokrom.',
    },
    royal_blue: {
      name: 'Biru Diraja',
      desc: 'Biru korporat dengan aksen biru jelas.',
    },
  },

  // Font presets (5 exact RESUME_FONT_PRESETS)
  fontPresets: {
    inter_clean: {
      name: 'Sans Kemas',
      desc: 'Sans-serif moden menggunakan fon sans tempatan/terbina yang tersedia.',
    },
    source_serif: {
      name: 'Serif Editorial',
      desc: 'Gaya serif halus menggunakan fon serif tempatan atau sandaran Georgia.',
    },
    ibm_plex: {
      name: 'Sans Teknikal',
      desc: 'Sans-serif tersusun dengan kebolehbacaan teknikal yang jelas.',
    },
    georgia_classic: {
      name: 'Georgia Klasik',
      desc: 'Tipografi serif tradisional Georgia dan Times untuk peranan formal.',
    },
    system_sans: {
      name: 'Sans Sistem',
      desc: 'Sans-serif sistem Arial / Helvetica untuk keserasian meluas.',
    },
  },

  // Paper sizes
  pageSizes: {
    A4: {
      name: 'A4',
      dimensions: '210 × 297 mm',
    },
    Letter: {
      name: 'US Letter',
      dimensions: '215.9 × 279.4 mm',
    },
  },

  // Layout options
  layouts: {
    single_column: {
      name: 'Satu Lajur',
      desc: 'Aliran bacaan terus dari atas ke bawah.',
    },
    two_column: {
      name: 'Dua Lajur',
      desc: 'Meletakkan Kemahiran, Bahasa, dan Pensijilan di lajur sisi.',
    },
  },
  twoColumnOrderNote:
    'Dalam susun atur dua lajur, Kemahiran, Bahasa, dan Pensijilan dipaparkan di lajur sisi manakala bahagian lain kekal di lajur utama. Mengalih bahagian mengekalkan susunan relatif dalam lajurnya.',

  // Spacing options
  spacings: {
    compact: {
      name: 'Padat',
      desc: 'Jarak lebih rapat untuk memuatkan lebih banyak butiran dengan selesa.',
    },
    standard: {
      name: 'Standard',
      desc: 'Jarak seimbang untuk kebolehbacaan harian.',
    },
    relaxed: {
      name: 'Longgar',
      desc: 'Ruang menegak lebih luas dan lapang.',
    },
  },

  // ATS-Friendly restrictions
  atsBannerTitle: 'Perlindungan Mesra ATS Aktif',
  atsBannerBody:
    'Mesra ATS menetapkan susun atur satu lajur warna arang neutral tanpa penjenamaan bagi memastikan susunan bacaan jelas untuk saringan pengambilan. Ia tidak menjamin keputusan ATS.',
  atsLockedShort: 'Ditetapkan untuk Mesra ATS',

  // Section visibility & ordering
  sectionsHelp:
    'Togol bahagian hidup atau mati tanpa memadamkan data profil tersimpan anda, dan gunakan butang Atas/Bawah untuk melaras susunan. Bahagian kosong kekal tersembunyi secara automatik.',
  sectionEmptyTag: 'Tiada data tersimpan',
  sectionVisibleLabel: 'Dipaparkan',
  sectionHiddenLabel: 'Disembunyikan',
  sectionMoveUpAria: 'Alih bahagian ke atas',
  sectionMoveDownAria: 'Alih bahagian ke bawah',
  resetOrderBtn: 'Tetap Semula Susunan Bahagian',

  // Reference display modes & confirmation
  referenceModeLabel: 'Paparan Rujukan Profesional',
  referenceModeAria: 'Pilih cara rujukan profesional dipaparkan pada resume anda',
  referenceModes: {
    upon_request: {
      name: 'Tersedia Atas Permintaan',
      desc: 'Memaparkan kenyataan ringkas sahaja. Butiran perujuk peribadi tidak dimuatkan.',
    },
    hidden: {
      name: 'Disembunyikan',
      desc: 'Menyembunyikan bahagian Rujukan sepenuhnya tanpa memuatkan butiran perujuk.',
    },
    show_details: {
      name: 'Sertakan Butiran Perujuk',
      desc: 'Menyertakan perujuk anda yang disahkan kebenarannya selepas pengesahan untuk sesi ini.',
    },
  },
  refSessionConfirmRequiredTitle: 'Pengesahan diperlukan untuk memaparkan butiran perujuk',
  refSessionConfirmRequiredBody:
    'Pilihan tersimpan anda menggunakan Sertakan Butiran Perujuk, tetapi maklumat hubungan perujuk peribadi kekal tersembunyi sehingga anda mengesahkan semula untuk sesi ini. Pratonton kini memaparkan "Rujukan profesional tersedia atas permintaan."',
  refConfirmNowBtn: 'Semak Amaran & Sahkan',
  refLoadingText: 'Memuatkan rujukan profesional anda yang disahkan kebenarannya…',
  refErrorTitle: 'Tidak dapat memuatkan rujukan profesional peribadi',
  refErrorBody:
    'Muat turun PDF dan cetakan resume lengkap dijeda semasa Sertakan Butiran Perujuk dipilih dan rujukan gagal dimuatkan. Cuba semula, atau tukar kepada "Tersedia Atas Permintaan" atau "Disembunyikan" untuk mengeksport tanpa butiran perujuk.',
  refRetryBtn: 'Cuba Muat Semula Rujukan',
  refSwitchUponRequestBtn: 'Guna "Atas Permintaan"',
  refNoEligibleTitle: 'Tiada rujukan disahkan kebenaran yang layak tersedia',
  refNoEligibleBody:
    'Tambah perujuk dengan pengesahan kebenaran di Profil Saya -> Rujukan untuk memaparkannya di sini. Pratonton memaparkan "Rujukan profesional tersedia atas permintaan."',
  refPartialExcludedNotice:
    'Satu atau lebih perujuk tersimpan tidak mempunyai bukti pengesahan kebenaran atau maklumat hubungan lengkap yang sah dan telah dikecualikan daripada resume.',
  refSectionHiddenNote:
    'Aktifkan bahagian Rujukan di atas untuk memaparkan rujukan pada resume anda.',
  refModalTitle: 'Sahkan Paparan Maklumat Hubungan Perujuk Peribadi',
  refModalIntro:
    'Sebelum memuatkan rujukan profesional peribadi anda ke dalam sesi resume ini, sila semak dan akui perkara privasi berikut:',
  refModalPoints: [
    'Nama, jawatan, organisasi, e-mel, dan nombor telefon perujuk anda akan dipaparkan dalam pratonton resume, PDF yang dimuat turun, dan dokumen cetakan.',
    'Sesiapa yang menerima PDF yang dimuat turun, cetakan, atau resume dikongsi anda boleh melihat maklumat hubungan tersebut.',
    'Sila pastikan setiap perujuk telah memberi kebenaran untuk anda berkongsi maklumat hubungan mereka pada resume anda.',
    'Kebenaran yang direkodkan sebelum ini dalam SaHARA ialah perakuan pengguna anda sendiri, bukan persetujuan yang disahkan secara bebas daripada perujuk.',
    'Memadamkan perujuk daripada profil anda kemudian tidak dapat menarik balik resume yang telah diedarkan.',
  ],
  refModalCancelBtn: 'Batal',
  refModalConfirmBtn: 'Saya Faham — Papar Butiran untuk Sesi Ini',

  // Optional SaHARA branding
  brandingLabel: 'Atribusi SaHARA Pilihan',
  brandingToggleLabel: 'Paparkan pengaki ringkas "Dihasilkan dengan SaHARA" pada resume',
  brandingHint:
    'Pilihan dan dimatikan secara lalai. Disembunyikan secara automatik dalam Mesra ATS.',

  // Reset confirmation modal
  resetModalTitle: 'Tetap Semula ke Lalai Templat?',
  resetModalBody:
    'Tindakan ini memulihkan tema warna, fon, susun atur, jarak, susunan bahagian, dan keterlihatan lalai bagi templat yang dipilih dalam pratonton semasa anda. Maklumat profil tersimpan dan rujukan profesional anda tidak akan dipadamkan. Simpan Pilihan selepas itu untuk mengekalkan tetapan semula.',
  resetModalCancelBtn: 'Batal',
  resetModalConfirmBtn: 'Tetap Semula Pratonton ke Lalai',

  // Navigation guard copy
  navGuardResumeTitle: 'Perubahan reka bentuk resume belum disimpan',
  navGuardResumeBody:
    'Anda mempunyai perubahan belum disimpan pada pilihan reka bentuk resume anda. Simpan sebelum keluar, kekal untuk terus menyunting, atau buang perubahan.',
  navGuardResumeStayBtn: 'Kekal dan Terus Menyunting',
  navGuardResumeSaveContinueBtn: 'Simpan Pilihan & Teruskan',
  navGuardResumeDiscardContinueBtn: 'Buang Perubahan Pilihan & Teruskan',

  // Template metadata (8 exact templates)
  templates: {
    ats_friendly: {
      name: 'Mesra ATS',
      shortDesc: 'Susun atur satu lajur bersih dan ringkas untuk sistem saringan pengambilan automatik.',
      context: 'Terbaik untuk portal kerja dalam talian, laman kerjaya korporat, dan permohonan ATS.',
    },
    classic: {
      name: 'Klasik',
      shortDesc: 'Tipografi serif tradisional dengan pengepala tengah dan garis pemisah kemas.',
      context: 'Terbaik untuk institusi formal, badan berkaitan kerajaan, dan peranan akademik.',
    },
    modern: {
      name: 'Moden',
      shortDesc: 'Struktur dua lajur kontemporari yang mengasingkan maklumat hubungan dan kemahiran daripada sejarah utama.',
      context: 'Terbaik untuk syarikat sektor swasta, syarikat pemula, dan peranan pelbagai disiplin.',
    },
    professional: {
      name: 'Profesional',
      shortDesc: 'Sepanduk pengepala korporat tersusun dengan sempadan bahagian jelas dan mudah dibaca.',
      context: 'Terbaik untuk majikan mapan, firma kejuruteraan, dan latihan industri korporat.',
    },
    executive: {
      name: 'Eksekutif',
      shortDesc: 'Hierarki editorial halus yang menonjolkan tajuk profesional, ringkasan, dan pencapaian utama.',
      context: 'Terbaik untuk peranan kepimpinan, calon berpengalaman, dan profil berimpak tinggi.',
    },
    creative: {
      name: 'Kreatif',
      shortDesc: 'Susun atur berfokus portfolio yang menonjolkan projek terpilih dan pautan disahkan.',
      context: 'Terbaik untuk UI/UX, portfolio perisian, media, dan permohonan berasaskan projek.',
    },
    fresh_graduate: {
      name: 'Graduan Baharu',
      shortDesc: 'Susun atur mengutamakan pendidikan dengan jangkaan tamat pengajian, kursus, dan projek.',
      context: 'Terbaik untuk pelajar tahun akhir, graduan baharu, dan pemohon latihan industri.',
    },
    stem_technical: {
      name: 'STEM / Teknikal',
      shortDesc: 'Susun atur teknikal yang mengutamakan alatan, kemahiran teknikal, dan projek kejuruteraan.',
      context: 'Terbaik untuk perisian, kejuruteraan, sains makmal, data, dan peranan teknikal TVET.',
    },
  },

  // Standard & template-contextual section headings (inside résumé document)
  sections: {
    summary: 'Ringkasan Profesional',
    executiveSummary: 'Ringkasan Eksekutif',
    careerProfile: 'Profil Kerjaya',
    education: 'Pendidikan',
    experience: 'Pengalaman Kerja',
    internshipsAndExperience: 'Latihan Industri & Pengalaman Kerja',
    projects: 'Projek',
    selectedProjects: 'Projek Terpilih',
    academicProjects: 'Projek Akademik & Praktikal',
    technicalProjects: 'Projek Teknikal',
    skills: 'Kemahiran',
    technicalSkills: 'Kemahiran Teknikal & Praktikal',
    coreSkills: 'Kemahiran Teras',
    certifications: 'Pensijilan',
    activities_awards: 'Aktiviti & Anugerah',
    relevantAchievements: 'Pencapaian & Kepimpinan Berkaitan',
    leadershipActivities: 'Kepimpinan Pelajar & Aktiviti',
    languages: 'Bahasa',
    references: 'Rujukan',
    contact: 'Maklumat Hubungan',
    links: 'Pautan',
    portfolioLinks: 'Portfolio & Pautan',
  },

  // Document labels & formatting copy
  labels: {
    technicalSkills: 'Teknikal:',
    practicalSkills: 'Praktikal:',
    softSkills: 'Kemahiran Insaniah:',
    cgpaPrefix: 'PNGK:',
    courseworkPrefix: 'Kursus Berkaitan:',
    honoursPrefix: 'Kepujian / Anugerah:',
    expectedGraduationPrefix: 'Jangkaan Tamat Pengajian:',
    expectedShortPrefix: 'Jangkaan',
    graduatedShortPrefix: 'Kohort',
    inProgress: 'Sedang Mengikuti Pengajian',
    targetGraduationPrefix: 'Sasaran Tamat Pengajian:',
    present: 'Kini',
    ongoing: 'Sedang Berlangsung',
    noExpiry: 'Tiada tamat tempoh',
    issuedPrefix: 'Dikeluarkan',
    expiresPrefix: 'Tamat tempoh',
    technologiesPrefix: 'Teknologi:',
    rolePrefix: 'Peranan:',
    referencesUponRequest: 'Rujukan profesional tersedia atas permintaan.',
    portfolioLabel: 'Portfolio',
    linkedinLabel: 'LinkedIn',
    githubLabel: 'GitHub',
    websiteLabel: 'Laman Web',
    projectLinkLabel: 'Pautan Projek',
    credentialLinkLabel: 'Sahkan Sijil',
    currentStudentTag: 'Pelajar Semasa',
  },

  // Work experience type labels
  workTypes: {
    internship: 'Latihan Industri',
    full_time: 'Sepenuh Masa',
    part_time: 'Separuh Masa',
    contract: 'Kontrak',
    freelance: 'Pekerja Bebas',
    industrial_training: 'Latihan Industri',
    apprenticeship: 'Perantisan',
  },

  // Project category labels
  projectCategories: {
    fyp: 'Projek Tahun Akhir',
    academic: 'Projek Akademik',
    personal: 'Projek Peribadi',
    capstone: 'Projek Capstone',
    hackathon: 'Hackathon',
    open_source: 'Sumber Terbuka',
    industry: 'Projek Industri',
    other: 'Projek',
  },

  // Activity & award category labels
  activityCategories: {
    club: 'Kelab / Persatuan',
    leadership: 'Kepimpinan',
    competition: 'Pertandingan',
    volunteering: 'Kesukarelawanan',
    award: 'Anugerah',
    scholarship: 'Biasiswa',
    publication: 'Penerbitan',
    other: 'Aktiviti',
  },

  monthsShort: [
    'Jan',
    'Feb',
    'Mac',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Ogo',
    'Sep',
    'Okt',
    'Nov',
    'Dis',
  ],
} as const;
