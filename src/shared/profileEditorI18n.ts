/**
 * Bilingual EN & BM copy for the Step 5C.2 Comprehensive Graduate/Student Profile Editor.
 * Imported into `src/shared/i18n.ts` under `TRANSLATIONS.{en,bm}.profileEditor` so
 * existing EN/BM key-parity tests automatically verify 100% completeness.
 */

export const PROFILE_EDITOR_EN = {
  // Editor header & navigation
  editorKicker: 'Comprehensive Graduate/Student Profile',
  editorSubtitle:
    'Required core fields are marked with *. All extended career, academic, project, and private reference sections are optional—complete what helps present your strengths.',
  sectionNavAria: 'Profile editor sections',
  mobileSectionLabel: 'Jump to profile section',
  optionalBadge: 'Optional',
  requiredBadge: 'Required',
  privateOwnerBadge: 'Private · Owner-Only',
  unsavedBadge: 'Unsaved',
  savedBadge: 'Saved',
  loadingExtended: 'Loading extended profile sections…',
  loadingReferences: 'Loading private references…',
  loadExtendedError:
    'We could not load your extended profile sections right now. Your core profile remains editable below.',
  loadReferencesError: 'We could not load your private professional references right now.',
  retryLoadBtn: 'Retry',
  retrySaveBtn: 'Retry Save',

  // 9 section titles & short descriptions
  secPersonalTitle: 'Personal Information',
  secPersonalDesc: 'Core identity, professional headline, general location, and career summary.',
  secAcademicTitle: 'Academic Background',
  secAcademicDesc: 'Primary qualification, academic stage, expected graduation, CGPA, and additional education.',
  secPreferencesTitle: 'Career Preferences',
  secPreferencesDesc: 'Target opportunity type, work field, location, availability, and employment status.',
  secWorkTitle: 'Work Experience',
  secWorkDesc: 'Industrial training, internships, full-time, part-time, contract, freelance, and volunteer roles.',
  secProjectsTitle: 'Projects',
  secProjectsDesc: 'Final-year project summary plus structured academic, personal, industry, and hackathon projects.',
  secActivitiesTitle: 'Activities & Awards',
  secActivitiesDesc: 'Leadership roles, student clubs, volunteering, competitions, scholarships, and awards.',
  secSkillsTitle: 'Skills & Certifications',
  secSkillsDesc: 'Technical, practical, and soft skills, languages, plus detailed credentials.',
  secLinksTitle: 'Professional Links',
  secLinksDesc: 'Portfolio, LinkedIn, GitHub, and up to 3 additional professional websites.',
  secReferencesTitle: 'Private Professional References',
  secReferencesDesc: 'Owner-only referee records with explicit permission confirmation.',

  // Save status & actions
  saveSectionBtn: 'Save Section Changes',
  savingSectionBtn: 'Saving…',
  cancelSectionBtn: 'Discard Unsaved Changes',
  saveReferencesBtn: 'Save Private References',
  savingReferencesBtn: 'Saving References…',
  cancelReferencesBtn: 'Discard Reference Changes',
  prevSectionBtn: 'Previous Section',
  nextSectionBtn: 'Next Section',
  unsavedChangesNotice: 'You have unsaved changes in this editor. Remember to save before leaving.',
  noChangesToSave: 'All changes in this section are already saved.',
  saveCoreSuccess: 'Core profile details saved.',
  saveExtendedSuccess: 'Extended profile details saved.',
  saveBothSuccess: 'Core profile details saved, and extended profile details saved in a separate request.',
  savePartialCoreOkExtFail:
    'Core profile details were saved, but extended profile details could not be saved yet. Your unsaved extended edits are preserved below—please review and retry.',
  savePartialExtOkCoreFail:
    'Extended profile details were saved, but core profile details could not be saved yet. Your unsaved core edits are preserved below—please review and retry.',
  saveReferencesSuccess: 'Private professional references saved securely.',
  layerStatusLabel: 'Save status:',
  layerCoreLabel: 'Core Profile',
  layerExtendedLabel: 'Extended Profile',
  layerReferencesLabel: 'Private References',
  layerStatusSaved: 'Saved',
  layerStatusUnsaved: 'Unsaved edits',
  layerStatusError: 'Needs attention',
  crossSectionErrorTitle: 'Please check validation errors in another section before saving:',
  jumpToSectionBtn: 'Go to section',
  confirmLeaveUnsaved:
    'You have unsaved profile edits. Are you sure you want to leave and discard unsaved changes?',

  // Step 5C.3: Unfinished structured entry protection (UX-5C-001)
  structuredDraftWorkflowHint:
    'Click Done to add this entry to your local draft, then click Save Section Changes to save it to your profile.',
  structuredRefDraftWorkflowHint:
    'Click Done to add this referee to your local draft, then click Save Private References to save it securely.',
  unfinishedEntrySaveBlocked:
    'You have an unfinished entry open below. Click Done to apply it to your draft or Cancel to close it before saving.',
  unfinishedEntryLeaveTitle: 'Finish or discard your open entry?',
  unfinishedEntryLeaveBody:
    'You have an unfinished entry open in this section. Leaving now will lose what you typed in that entry form.',
  stayFinishEntryBtn: 'Stay & Finish Entry',
  discardUnfinishedEntryBtn: 'Discard Open Entry & Switch',

  // Step 5C.3: Navigation guard dialog (UX-5C-002)
  navGuardTitle: 'You have unsaved changes',
  navGuardBody:
    'If you leave now without saving, your unsaved changes will be lost. How would you like to continue?',
  navGuardFinishEntryFirst:
    'An entry form is currently open. Stay to click Done (or Cancel) before saving, or discard all unsaved changes.',
  navGuardStayBtn: 'Stay & Continue Editing',
  navGuardReturnToEditingBtn: 'Return to Editing',
  navGuardSaveContinueBtn: 'Save Changes & Continue',
  navGuardSavingBtn: 'Saving…',
  navGuardSwitchingBtn: 'Switching…',
  navGuardRetrySwitchBtn: 'Retry Role Switch',
  navGuardDiscardContinueBtn: 'Discard Changes & Continue',
  navGuardBlockedValidation:
    'Your changes could not be saved because one or more fields need attention before leaving.',
  navGuardBlockedSaveFailed:
    'Your changes could not be saved right now. Review the message and try again, or return to editing.',
  navGuardSwitchFailedAfterSave:
    'Your changes were saved, but switching roles did not complete. Retry switching without saving again.',
  navGuardSessionExpired:
    'Your session expired or could not be verified. Return to editing or start a fresh demo session to continue.',

  // Step 5C.3: Delayed save reconciliation notice (UX-5C-003 / UX-5C-004)
  savePreservedNewerEdits:
    'Previous changes were saved. Newer edits you made while saving were preserved—click Save again when ready.',
  navGuardNewerEditsRemain:
    'Previous changes were saved, but newer unsaved edits remain. You have stayed in the editor so nothing is lost—review and save again before leaving.',

  // Step 5C.3: Server validation error banner (VAL-5C-002)
  serverFieldErrorTitle: 'Please review the highlighted field below:',

  // Section 1: Personal Information
  registeredEmailLabel: 'Registered Email (Read-Only)',
  registeredEmailHint: 'Your account sign-in email is managed securely and cannot be changed here.',
  headlineLabel: 'Professional Headline',
  headlinePlaceholder: 'e.g., Final-Year Computer Science Student | Aspiring Software Engineer',
  headlineExample: 'Example: “Final-Year Computer Science Student | Aspiring Software Engineer”',
  headlineCounter: '{count} / {max} characters',
  currentLocationLabel: 'Current Location (City / District / State)',
  currentLocationPlaceholder: 'e.g., Kota Kinabalu, Sabah',
  currentLocationHint:
    'Where you are currently based (general city, district, or state only—never enter a full home address). This is kept separate from your preferred work location.',

  // Section 2: Academic Background
  primaryAcademicCardTitle: 'Primary Qualification',
  extendedAcademicCardTitle: 'Academic Stage, Expected Graduation & CGPA',
  academicStageLabel: 'Academic Stage',
  academicStagePlaceholder: 'Select academic stage (optional)',
  academicStageHint:
    'Describes your current academic progression independently of your employment status or graduation year.',
  expectedGradMonthLabel: 'Expected Graduation Month',
  expectedGradMonthHint:
    'Use this optional month/year if you are currently studying or expecting convocation. It does not overwrite your existing Graduation Year field above.',
  activeStudentGradGuidance:
    'As a current or final-year student, you may record your expected completion month here without needing an official graduation date yet.',
  cgpaLabel: 'CGPA (Optional)',
  cgpaPlaceholder: 'e.g., 3.65',
  cgpaScaleLabel: 'Grading Scale',
  cgpaScalePlaceholder: 'e.g., 4.00',
  cgpaHint:
    'Enter both CGPA and grading scale together (up to 2 decimal places, e.g. 3.65 out of 4.00), or leave both blank. CGPA remains private to you in this stage.',
  clearCgpaBtn: 'Clear CGPA',
  additionalEducationTitle: 'Additional Education History',
  additionalEducationDesc:
    'Add prior diplomas, foundation programmes, TVET certificates, or additional degrees without duplicating your primary qualification above.',
  addEducationBtn: 'Add Education Entry',
  editEducationTitle: 'Edit Education Entry',
  newEducationTitle: 'New Education Entry',
  eduInstitutionLabel: 'Institution',
  eduInstitutionPlaceholder: 'e.g., Politeknik Kota Kinabalu',
  eduQualificationLabel: 'Qualification',
  eduQualificationPlaceholder: 'e.g., Diploma in Electrical Engineering',
  eduProgrammeLabel: 'Programme / Field of Study',
  eduProgrammePlaceholder: 'e.g., Electrical & Electronic Engineering',
  eduStartMonthLabel: 'Start Month',
  eduEndMonthLabel: 'End Month',
  eduIsCurrentLabel: 'Currently studying in this programme',
  eduCourseworkLabel: 'Relevant Coursework',
  eduCourseworkPlaceholder: 'Type a subject and click Add (e.g., Power Electronics)',
  eduHonoursLabel: 'Academic Honours / Awards (Optional)',
  eduHonoursPlaceholder: 'e.g., Dean’s List (4 Semesters)',
  additionalEducationEmpty: 'No additional education entries added yet.',

  // Section 3: Career Preferences
  opportunityPrefLabel: 'Target Opportunity Preference',
  opportunityPrefPlaceholder: 'Select opportunity preference (optional)',
  opportunityPrefHint:
    'Academic stage, employment status, and opportunity preference are independent—for example, an active student may seek an internship, or an employed graduate may seek a new full-time role.',
  employmentStatusFieldLabel: 'Current Employment Status',
  employmentStatusFieldPlaceholder: 'Select employment status (optional)',
  employmentStatusSyncNote:
    'Updating your employment status here stays independent of your academic stage and opportunity preference.',

  // Section 4: Work Experience
  legacyInternshipCardTitle: 'Primary Industrial Training / Internship Summary',
  legacyInternshipCompatNote:
    'Your existing internship summary is preserved here for backward compatibility. You may also record multiple structured roles below; matching internship records are not duplicated in future resume normalisation.',
  structuredWorkTitle: 'Structured Work & Internship History',
  structuredWorkDesc:
    'Record internships, part-time jobs, full-time roles, freelance work, apprenticeships, contracts, or volunteering.',
  addWorkBtn: 'Add Work Experience',
  editWorkTitle: 'Edit Work Experience',
  newWorkTitle: 'New Work Experience',
  workOrgLabel: 'Organisation / Company',
  workOrgPlaceholder: 'e.g., Sabah Digital Innovation Hub',
  workPositionLabel: 'Position / Job Title',
  workPositionPlaceholder: 'e.g., Junior Software Intern',
  workTypeLabel: 'Experience Type',
  workLocationLabel: 'Location (Optional)',
  workLocationPlaceholder: 'e.g., Kota Kinabalu, Sabah',
  workStartMonthLabel: 'Start Month',
  workEndMonthLabel: 'End Month',
  workIsCurrentLabel: 'I currently work or intern here',
  workDescLabel: 'Role Description (Optional)',
  workDescPlaceholder: 'Briefly describe your responsibilities and scope of work.',
  workHighlightsLabel: 'Key Achievements & Responsibilities',
  workHighlightsPlaceholder: 'Type an achievement highlight and click Add',
  workEmpty: 'No structured work experience entries added yet.',

  // Section 5: Projects
  legacyFypCardTitle: 'Primary Final-Year Project (FYP) Summary',
  legacyFypCompatNote:
    'Your existing FYP summary is preserved here. Adding structured projects below will not erase your FYP summary, and matching FYP entries are deduplicated when building resumes.',
  structuredProjectsTitle: 'Structured Projects Portfolio',
  structuredProjectsDesc:
    'Showcase FYP, academic, personal, industry, hackathon, research, or open-source projects with tools and links.',
  addProjectBtn: 'Add Project',
  editProjectTitle: 'Edit Project',
  newProjectTitle: 'New Project',
  projectTitleLabel: 'Project Title',
  projectTitlePlaceholder: 'e.g., Solar Panel Fault Monitoring Dashboard',
  projectRoleLabel: 'Your Role (Optional)',
  projectRolePlaceholder: 'e.g., Full-Stack Developer / Team Lead',
  projectCategoryLabel: 'Project Category',
  projectStartMonthLabel: 'Start Month (Optional)',
  projectEndMonthLabel: 'End Month (Optional)',
  projectOngoingLabel: 'This project is currently ongoing',
  projectDescLabel: 'Project Description (Optional)',
  projectDescPlaceholder: 'Explain the problem solved, methodology, and outcome.',
  projectTechLabel: 'Technologies & Tools',
  projectTechPlaceholder: 'e.g., React, Python, PostgreSQL',
  projectUrlLabel: 'Project Link (Optional)',
  projectUrlPlaceholder: 'https://github.com/username/project',
  projectHighlightsLabel: 'Key Highlights',
  projectHighlightsPlaceholder: 'Type a measurable outcome or highlight and click Add',
  projectsEmpty: 'No structured project entries added yet.',

  // Section 6: Activities & Awards
  activitiesTitle: 'Leadership, Extracurriculars, Awards & Community',
  activitiesDesc:
    'Highlight student leadership, volunteering, competitions, scholarships, awards, and community involvement.',
  addActivityBtn: 'Add Activity or Award',
  editActivityTitle: 'Edit Activity or Award',
  newActivityTitle: 'New Activity or Award',
  activityTitleLabel: 'Activity, Role, or Award Title',
  activityTitlePlaceholder: 'e.g., President, UMS Computing Society',
  activityCategoryLabel: 'Category',
  activityOrgLabel: 'Organisation / Event (Optional)',
  activityOrgPlaceholder: 'e.g., Universiti Malaysia Sabah',
  activityRoleLabel: 'Position / Role (Optional)',
  activityRolePlaceholder: 'e.g., Committee Chairperson',
  activityStartMonthLabel: 'Start Month (Optional)',
  activityEndMonthLabel: 'End Month (Optional)',
  activityOngoingLabel: 'Ongoing involvement',
  activityDescLabel: 'Description (Optional)',
  activityDescPlaceholder: 'Describe your contribution or scope of involvement.',
  activityAchievementLabel: 'Recognition / Outcome (Optional)',
  activityAchievementPlaceholder: 'e.g., Gold Medallist among 24 Borneo university teams',
  activitiesEmpty: 'No activities or awards added yet.',

  // Section 7: Skills & Certifications
  coreSkillsCardTitle: 'Core Skills, Languages & Summary Certifications',
  detailedCertsTitle: 'Detailed Certifications & Credentials',
  detailedCertsDesc:
    'Record issuing organisations, issue/expiry dates, and optional verification details without removing your legacy certification tags above. Document uploads are not part of this stage.',
  detailedCertsPrivacyNote:
    'Structured credential IDs and URLs remain owner-only during this stage and are never exposed in employer or CEDeC responses.',
  addCertBtn: 'Add Detailed Certification',
  editCertTitle: 'Edit Certification',
  newCertTitle: 'New Certification',
  certNameLabel: 'Certification Name',
  certNamePlaceholder: 'e.g., AWS Certified Cloud Practitioner',
  certIssuerLabel: 'Issuing Organisation',
  certIssuerPlaceholder: 'e.g., Amazon Web Services',
  certIssueMonthLabel: 'Issue Month',
  certExpiryMonthLabel: 'Expiry Month (Optional)',
  certNoExpiryHint: 'Leave expiry blank if this certification does not expire.',
  certCredentialIdLabel: 'Credential ID (Optional)',
  certCredentialIdPlaceholder: 'e.g., AWS-CCP-2026-001',
  certCredentialUrlLabel: 'Verification URL (Optional)',
  certCredentialUrlPlaceholder: 'https://www.credly.com/badges/example',
  certsEmpty: 'No detailed certification entries added yet.',

  // Section 8: Professional Links
  linksCardTitle: 'Portfolio & Professional Profiles',
  linksPrivacyNote:
    'LinkedIn, GitHub, and additional professional links remain owner-only during this stage and only accept standard http:// or https:// web addresses.',
  linkedinUrlLabel: 'LinkedIn Profile URL (Optional)',
  linkedinUrlPlaceholder: 'https://www.linkedin.com/in/your-name',
  githubUrlLabel: 'GitHub Profile URL (Optional)',
  githubUrlPlaceholder: 'https://github.com/your-username',
  otherLinksTitle: 'Additional Professional Links',
  otherLinksDesc: 'Add up to 3 additional links such as a personal website, research profile, or design portfolio.',
  addLinkBtn: 'Add Link',
  editLinkTitle: 'Edit Link',
  newLinkTitle: 'New Link',
  linkLabelField: 'Link Label',
  linkLabelPlaceholder: 'e.g., Personal Website / Research Portfolio',
  linkUrlField: 'Website URL',
  linkUrlPlaceholder: 'https://example.com/portfolio',
  linksEmpty: 'No additional professional links added yet.',
  openLinkAria: 'Open {label} in a new tab',

  // Section 9: Private Professional References
  referencesPrivateBannerTitle: 'Strictly Private · Visible Only to You',
  referencesPrivateBannerBody:
    'Professional references are stored in your private profile record and are NEVER shown in employer discovery, employer referrals, CEDeC directories, CSV exports, analytics, or your current resume preview (which defaults to “References available upon request”).',
  referencesConsentNoticeTitle: 'Referee Permission Required',
  referencesConsentNoticeBody:
    'Before saving anyone’s personal contact details, you must obtain their explicit permission to be listed as your referee. Your confirmation records your attestation only and is not independent verification by SaHARA. If permission is withdrawn, remove the reference immediately.',
  addReferenceBtn: 'Add Professional Reference',
  editReferenceTitle: 'Edit Professional Reference',
  newReferenceTitle: 'New Professional Reference',
  refNameLabel: 'Referee Full Name',
  refNamePlaceholder: 'e.g., Dr. Elena Lim (Fictional Example)',
  refPositionLabel: 'Position / Title',
  refPositionPlaceholder: 'e.g., Senior Lecturer',
  refOrgLabel: 'Organisation / Institution',
  refOrgPlaceholder: 'e.g., Universiti Malaysia Sabah',
  refRelationshipLabel: 'Relationship to You',
  refRelationshipPlaceholder: 'e.g., Academic Supervisor',
  refRelationshipSuggestionsLabel: 'Suggested relationships:',
  refRelLecturer: 'Lecturer',
  refRelAcademicSupervisor: 'Academic supervisor',
  refRelInternshipSupervisor: 'Internship supervisor',
  refRelPreviousEmployer: 'Previous employer',
  refRelMentor: 'Professional mentor',
  refEmailLabel: 'Referee Email (Optional)',
  refEmailPlaceholder: 'e.g., referee@example.invalid',
  refPhoneLabel: 'Referee Phone (Optional)',
  refPhonePlaceholder: 'e.g., 088-0000101',
  refConsentCheckboxLabel:
    'I confirm that I have obtained this referee’s explicit permission to store their details privately in my SaHARA account.',
  refConsentReconfirmNote:
    'Because you modified this referee’s identity or contact details, please tick the box above again to re-confirm permission before saving.',
  refConsentRecordedLabel: 'Permission attested on {date}',
  refConsentPendingServer: 'Server timestamp will be recorded upon saving',
  referencesEmpty:
    'No professional references stored. This section is completely optional—your resume will default to “References available upon request”.',

  // Common repeatable controls & month/year picker
  entriesCount: '{count} / {max} entries',
  limitReachedHint: 'Maximum of {max} entries reached. Remove an entry to add another.',
  addItemBtn: 'Add',
  applyEntryBtn: 'Done',
  cancelEntryBtn: 'Cancel',
  editBtn: 'Edit',
  removeBtn: 'Remove',
  clearDateBtn: 'Clear',
  monthPlaceholder: 'Month',
  yearPlaceholder: 'Year',
  presentLabel: 'Present',
  ongoingLabel: 'Ongoing',
  confirmRemoveTitle: 'Remove this entry?',
  confirmRemoveDesc: 'Are you sure you want to remove “{label}”? You can still cancel unsaved changes before saving the section.',
  confirmRemoveRefDesc: 'Are you sure you want to remove referee “{label}”? Click Save Private References afterwards to persist the removal.',
  confirmRemoveAction: 'Remove Entry',
  confirmCancelAction: 'Keep Entry',

  // Month names
  months: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],

  // Inline validation messages
  errRequiredField: 'This field is required.',
  errMaxLength: 'Must be {max} characters or fewer.',
  errMonthIncomplete: 'Please select both month and year, or clear both.',
  errStartMonthRequired: 'Start month and year are required.',
  errEndMonthRequired: 'End month and year are required unless marked as current.',
  errEndBeforeStart: 'End date cannot be earlier than start date.',
  errExpiryBeforeIssue: 'Expiry date cannot be earlier than issue date.',
  errCgpaPairRequired: 'Enter both CGPA and grading scale together, or clear both.',
  errCgpaInvalidNumber: 'CGPA and grading scale must be valid numbers.',
  errCgpaDecimalPrecision: 'Use up to 2 decimal places (for example, 3.65 out of 4.00).',
  errCgpaRange: 'CGPA must be between 0 and the selected grading scale (max 100).',
  errInvalidUrl: 'Enter a valid web address starting with https:// or http://.',
  errInvalidEmail: 'Please enter a valid email address or leave it blank.',
  errRefConsentRequired: 'You must confirm that this referee has given permission before saving.',
  errItemMaxLength: 'Each item must be {max} characters or fewer.',
  errItemLimitReached: 'Maximum of {max} items reached.',
  errSensitiveIdBlocked: 'Do not include MyKad or identity card numbers anywhere in your profile.',
} as const;

export type ProfileEditorTranslations = {
  readonly [K in keyof typeof PROFILE_EDITOR_EN]: (typeof PROFILE_EDITOR_EN)[K] extends readonly string[]
    ? readonly string[]
    : string;
};

export const PROFILE_EDITOR_BM: ProfileEditorTranslations = {
  // Editor header & navigation
  editorKicker: 'Profil Lengkap Graduan/Pelajar',
  editorSubtitle:
    'Ruangan teras wajib ditanda *. Semua bahagian lanjutan kerjaya, akademik, projek dan rujukan peribadi adalah pilihan—lengkapkan maklumat yang menonjolkan kekuatan anda.',
  sectionNavAria: 'Bahagian penyunting profil',
  mobileSectionLabel: 'Lompat ke bahagian profil',
  optionalBadge: 'Pilihan',
  requiredBadge: 'Wajib',
  privateOwnerBadge: 'Peribadi · Pemilik Sahaja',
  unsavedBadge: 'Belum Disimpan',
  savedBadge: 'Disimpan',
  loadingExtended: 'Memuatkan bahagian profil lanjutan…',
  loadingReferences: 'Memuatkan rujukan peribadi…',
  loadExtendedError:
    'Kami tidak dapat memuatkan bahagian profil lanjutan buat masa ini. Profil teras anda masih boleh disunting di bawah.',
  loadReferencesError: 'Kami tidak dapat memuatkan rujukan profesional peribadi anda buat masa ini.',
  retryLoadBtn: 'Cuba Semula',
  retrySaveBtn: 'Cuba Simpan Semula',

  // 9 section titles & short descriptions
  secPersonalTitle: 'Maklumat Peribadi',
  secPersonalDesc: 'Identiti teras, tajuk profesional, lokasi semasa umum dan ringkasan kerjaya.',
  secAcademicTitle: 'Latar Belakang Akademik',
  secAcademicDesc: 'Kelayakan utama, peringkat akademik, jangkaan graduasi, PNGK dan pendidikan tambahan.',
  secPreferencesTitle: 'Keutamaan Kerjaya',
  secPreferencesDesc: 'Jenis peluang sasaran, bidang kerja, lokasi, kesediaan dan status pekerjaan.',
  secWorkTitle: 'Pengalaman Kerja',
  secWorkDesc: 'Latihan industri, kerja sepenuh/separuh masa, kontrak, bebas dan sukarelawan.',
  secProjectsTitle: 'Projek',
  secProjectsDesc: 'Ringkasan Projek Tahun Akhir serta projek akademik, peribadi, industri dan hackathon.',
  secActivitiesTitle: 'Aktiviti & Anugerah',
  secActivitiesDesc: 'Kepimpinan, persatuan pelajar, kesukarelawanan, pertandingan, biasiswa dan anugerah.',
  secSkillsTitle: 'Kemahiran & Pensijilan',
  secSkillsDesc: 'Kemahiran teknikal, praktikal dan insaniah, bahasa serta kelayakan pensijilan terperinci.',
  secLinksTitle: 'Pautan Profesional',
  secLinksDesc: 'Portfolio, LinkedIn, GitHub dan sehingga 3 pautan profesional tambahan.',
  secReferencesTitle: 'Rujukan Profesional Peribadi',
  secReferencesDesc: 'Rekod perujuk pemilik sahaja dengan pengesahan kebenaran jelas.',

  // Save status & actions
  saveSectionBtn: 'Simpan Perubahan Bahagian',
  savingSectionBtn: 'Menyimpan…',
  cancelSectionBtn: 'Batal Perubahan Belum Disimpan',
  saveReferencesBtn: 'Simpan Rujukan Peribadi',
  savingReferencesBtn: 'Menyimpan Rujukan…',
  cancelReferencesBtn: 'Batal Perubahan Rujukan',
  prevSectionBtn: 'Bahagian Sebelumnya',
  nextSectionBtn: 'Bahagian Seterusnya',
  unsavedChangesNotice: 'Anda mempunyai perubahan yang belum disimpan dalam penyunting ini. Sila simpan sebelum keluar.',
  noChangesToSave: 'Semua perubahan dalam bahagian ini telah disimpan.',
  saveCoreSuccess: 'Butiran profil teras berjaya disimpan.',
  saveExtendedSuccess: 'Butiran profil lanjutan berjaya disimpan.',
  saveBothSuccess: 'Butiran profil teras dan butiran profil lanjutan berjaya disimpan melalui permintaan berasingan.',
  savePartialCoreOkExtFail:
    'Butiran profil teras telah disimpan, tetapi butiran profil lanjutan belum dapat disimpan. Suntingan lanjutan anda dikekalkan di bawah—sila semak dan cuba semula.',
  savePartialExtOkCoreFail:
    'Butiran profil lanjutan telah disimpan, tetapi butiran profil teras belum dapat disimpan. Suntingan teras anda dikekalkan di bawah—sila semak dan cuba semula.',
  saveReferencesSuccess: 'Rujukan profesional peribadi berjaya disimpan dengan selamat.',
  layerStatusLabel: 'Status simpanan:',
  layerCoreLabel: 'Profil Teras',
  layerExtendedLabel: 'Profil Lanjutan',
  layerReferencesLabel: 'Rujukan Peribadi',
  layerStatusSaved: 'Disimpan',
  layerStatusUnsaved: 'Belum disimpan',
  layerStatusError: 'Perlu semakan',
  crossSectionErrorTitle: 'Sila semak ralat pengesahan pada bahagian lain sebelum menyimpan:',
  jumpToSectionBtn: 'Pergi ke bahagian',
  confirmLeaveUnsaved:
    'Anda mempunyai suntingan profil yang belum disimpan. Adakah anda pasti mahu keluar dan membuang perubahan tersebut?',

  // Step 5C.3: Unfinished structured entry protection (UX-5C-001)
  structuredDraftWorkflowHint:
    'Klik Selesai untuk menambah rekod ini ke draf tempatan anda, kemudian klik Simpan Perubahan Bahagian untuk menyimpannya ke profil anda.',
  structuredRefDraftWorkflowHint:
    'Klik Selesai untuk menambah perujuk ini ke draf tempatan anda, kemudian klik Simpan Rujukan Peribadi untuk menyimpannya dengan selamat.',
  unfinishedEntrySaveBlocked:
    'Anda mempunyai rekod yang belum selesai dibuka di bawah. Klik Selesai untuk memasukkannya ke draf atau Batal untuk menutupnya sebelum menyimpan.',
  unfinishedEntryLeaveTitle: 'Selesaikan atau buang rekod yang sedang dibuka?',
  unfinishedEntryLeaveBody:
    'Anda mempunyai borang rekod yang belum selesai dalam bahagian ini. Menukar bahagian sekarang akan membuang apa yang anda taip dalam borang tersebut.',
  stayFinishEntryBtn: 'Kekal & Selesaikan Rekod',
  discardUnfinishedEntryBtn: 'Buang Rekod Terbuka & Tukar',

  // Step 5C.3: Navigation guard dialog (UX-5C-002)
  navGuardTitle: 'Anda mempunyai perubahan yang belum disimpan',
  navGuardBody:
    'Jika anda keluar sekarang tanpa menyimpan, perubahan belum disimpan anda akan hilang. Bagaimana anda ingin meneruskan?',
  navGuardFinishEntryFirst:
    'Borang rekod masih dibuka. Kekal untuk klik Selesai (atau Batal) sebelum menyimpan, atau buang semua perubahan belum disimpan.',
  navGuardStayBtn: 'Kekal & Teruskan Menyunting',
  navGuardReturnToEditingBtn: 'Kembali Menyunting',
  navGuardSaveContinueBtn: 'Simpan Perubahan & Teruskan',
  navGuardSavingBtn: 'Menyimpan…',
  navGuardSwitchingBtn: 'Menukar…',
  navGuardRetrySwitchBtn: 'Cuba Tukar Peranan Semula',
  navGuardDiscardContinueBtn: 'Buang Perubahan & Teruskan',
  navGuardBlockedValidation:
    'Perubahan anda tidak dapat disimpan kerana satu atau lebih ruangan perlu disemak sebelum keluar.',
  navGuardBlockedSaveFailed:
    'Perubahan anda tidak dapat disimpan buat masa ini. Semak mesej dan cuba lagi, atau kembali menyunting.',
  navGuardSwitchFailedAfterSave:
    'Perubahan anda telah disimpan, tetapi penukaran peranan tidak selesai. Cuba tukar semula tanpa menyimpan lagi.',
  navGuardSessionExpired:
    'Sesi anda telah tamat tempoh atau tidak dapat disahkan. Kembali menyunting atau mulakan sesi demo baharu untuk meneruskan.',

  // Step 5C.3: Delayed save reconciliation notice (UX-5C-003 / UX-5C-004)
  savePreservedNewerEdits:
    'Perubahan terdahulu telah disimpan. Suntingan baharu yang dibuat semasa proses simpanan telah dikekalkan—klik Simpan semula apabila sedia.',
  navGuardNewerEditsRemain:
    'Perubahan terdahulu telah disimpan, tetapi suntingan baharu yang belum disimpan masih wujud. Anda kekal dalam penyunting supaya tiada data hilang—semak dan simpan semula sebelum keluar.',

  // Step 5C.3: Server validation error banner (VAL-5C-002)
  serverFieldErrorTitle: 'Sila semak ruangan yang ditandakan di bawah:',

  // Section 1: Personal Information
  registeredEmailLabel: 'E-mel Berdaftar (Baca Sahaja)',
  registeredEmailHint: 'E-mel log masuk akaun anda diurus secara selamat dan tidak boleh ditukar di sini.',
  headlineLabel: 'Tajuk Profesional',
  headlinePlaceholder: 'cth., Pelajar Tahun Akhir Sains Komputer | Bakal Jurutera Perisian',
  headlineExample: 'Contoh: “Pelajar Tahun Akhir Sains Komputer | Bakal Jurutera Perisian”',
  headlineCounter: '{count} / {max} aksara',
  currentLocationLabel: 'Lokasi Semasa (Bandar / Daerah / Negeri)',
  currentLocationPlaceholder: 'cth., Kota Kinabalu, Sabah',
  currentLocationHint:
    'Lokasi am tempat anda berada sekarang (bandar, daerah atau negeri sahaja—jangan masukkan alamat rumah penuh). Ruangan ini berasingan daripada lokasi kerja pilihan anda.',

  // Section 2: Academic Background
  primaryAcademicCardTitle: 'Kelayakan Utama',
  extendedAcademicCardTitle: 'Peringkat Akademik, Jangkaan Graduasi & PNGK',
  academicStageLabel: 'Peringkat Akademik',
  academicStagePlaceholder: 'Pilih peringkat akademik (pilihan)',
  academicStageHint:
    'Menerangkan tahap pengajian semasa anda secara berasingan daripada status pekerjaan atau tahun graduasi.',
  expectedGradMonthLabel: 'Bulan Jangkaan Graduasi',
  expectedGradMonthHint:
    'Gunakan bulan/tahun pilihan ini jika anda masih menuntut atau menunggu konvokesyen. Ia tidak menggantikan Tahun Graduasi sedia ada di atas.',
  activeStudentGradGuidance:
    'Sebagai pelajar semasa atau tahun akhir, anda boleh merekodkan bulan jangkaan tamat pengajian di sini tanpa memerlukan tarikh graduasi rasmi.',
  cgpaLabel: 'PNGK / CGPA (Pilihan)',
  cgpaPlaceholder: 'cth., 3.65',
  cgpaScaleLabel: 'Skala Pemarkahan',
  cgpaScalePlaceholder: 'cth., 4.00',
  cgpaHint:
    'Masukkan kedua-dua PNGK dan skala pemarkahan bersama (maksimum 2 tempat perpuluhan, cth. 3.65 daripada 4.00), atau kosongkan kedua-duanya. PNGK kekal peribadi kepada anda pada peringkat ini.',
  clearCgpaBtn: 'Kosongkan PNGK',
  additionalEducationTitle: 'Sejarah Pendidikan Tambahan',
  additionalEducationDesc:
    'Tambah diploma terdahulu, program asasi, sijil TVET atau ijazah tambahan tanpa menduplikasi kelayakan utama anda di atas.',
  addEducationBtn: 'Tambah Rekod Pendidikan',
  editEducationTitle: 'Sunting Rekod Pendidikan',
  newEducationTitle: 'Rekod Pendidikan Baharu',
  eduInstitutionLabel: 'Institusi',
  eduInstitutionPlaceholder: 'cth., Politeknik Kota Kinabalu',
  eduQualificationLabel: 'Kelayakan',
  eduQualificationPlaceholder: 'cth., Diploma Kejuruteraan Elektrik',
  eduProgrammeLabel: 'Program / Bidang Pengajian',
  eduProgrammePlaceholder: 'cth., Kejuruteraan Elektrik & Elektronik',
  eduStartMonthLabel: 'Bulan Mula',
  eduEndMonthLabel: 'Bulan Tamat',
  eduIsCurrentLabel: 'Sedang mengikuti program ini',
  eduCourseworkLabel: 'Kursus Berkaitan',
  eduCourseworkPlaceholder: 'Taip subjek dan klik Tambah (cth., Elektronik Kuasa)',
  eduHonoursLabel: 'Anugerah Akademik / Kepujian (Pilihan)',
  eduHonoursPlaceholder: 'cth., Senarai Dekan (4 Semester)',
  additionalEducationEmpty: 'Belum ada rekod pendidikan tambahan.',

  // Section 3: Career Preferences
  opportunityPrefLabel: 'Keutamaan Peluang Kerjaya',
  opportunityPrefPlaceholder: 'Pilih keutamaan peluang (pilihan)',
  opportunityPrefHint:
    'Peringkat akademik, status pekerjaan dan keutamaan peluang adalah berasingan—contohnya pelajar aktif boleh mencari latihan industri, atau graduan bekerja boleh mencari peluang sepenuh masa baharu.',
  employmentStatusFieldLabel: 'Status Pekerjaan Semasa',
  employmentStatusFieldPlaceholder: 'Pilih status pekerjaan (pilihan)',
  employmentStatusSyncNote:
    'Mengemas kini status pekerjaan di sini kekal berasingan daripada peringkat akademik dan keutamaan peluang anda.',

  // Section 4: Work Experience
  legacyInternshipCardTitle: 'Ringkasan Latihan Industri Utama',
  legacyInternshipCompatNote:
    'Ringkasan latihan industri sedia ada dikekalkan di sini untuk keserasian. Anda juga boleh menambah beberapa pengalaman kerja berstruktur di bawah; rekod yang sepadan tidak akan diduplikasi semasa penyediaan resume.',
  structuredWorkTitle: 'Sejarah Pengalaman Kerja & Latihan Industri Berstruktur',
  structuredWorkDesc:
    'Rekodkan latihan industri, kerja separuh/sepenuh masa, kerja bebas, perantisan, kontrak atau sukarelawan.',
  addWorkBtn: 'Tambah Pengalaman Kerja',
  editWorkTitle: 'Sunting Pengalaman Kerja',
  newWorkTitle: 'Pengalaman Kerja Baharu',
  workOrgLabel: 'Organisasi / Syarikat',
  workOrgPlaceholder: 'cth., Sabah Digital Innovation Hub',
  workPositionLabel: 'Jawatan / Peranan',
  workPositionPlaceholder: 'cth., Pelatih Kejuruteraan Perisian',
  workTypeLabel: 'Jenis Pengalaman',
  workLocationLabel: 'Lokasi (Pilihan)',
  workLocationPlaceholder: 'cth., Kota Kinabalu, Sabah',
  workStartMonthLabel: 'Bulan Mula',
  workEndMonthLabel: 'Bulan Tamat',
  workIsCurrentLabel: 'Saya masih bekerja atau menjalani latihan di sini',
  workDescLabel: 'Huraian Peranan (Pilihan)',
  workDescPlaceholder: 'Terangkan secara ringkas tanggungjawab dan skop kerja anda.',
  workHighlightsLabel: 'Pencapaian & Tanggungjawab Utama',
  workHighlightsPlaceholder: 'Taip satu pencapaian utama dan klik Tambah',
  workEmpty: 'Belum ada rekod pengalaman kerja berstruktur.',

  // Section 5: Projects
  legacyFypCardTitle: 'Ringkasan Projek Tahun Akhir (PTA / FYP)',
  legacyFypCompatNote:
    'Ringkasan PTA sedia ada anda dikekalkan di sini. Menambah projek berstruktur di bawah tidak akan memadamkan ringkasan PTA anda, dan rekod yang sepadan dielakkan daripada berulang dalam resume.',
  structuredProjectsTitle: 'Portfolio Projek Berstruktur',
  structuredProjectsDesc:
    'Pamerkan PTA, projek akademik, peribadi, industri, hackathon, penyelidikan atau sumber terbuka bersama teknologi dan pautan.',
  addProjectBtn: 'Tambah Projek',
  editProjectTitle: 'Sunting Projek',
  newProjectTitle: 'Projek Baharu',
  projectTitleLabel: 'Tajuk Projek',
  projectTitlePlaceholder: 'cth., Papan Pemuka Pemantauan Kerosakan Panel Solar',
  projectRoleLabel: 'Peranan Anda (Pilihan)',
  projectRolePlaceholder: 'cth., Pembangun Full-Stack / Ketua Pasukan',
  projectCategoryLabel: 'Kategori Projek',
  projectStartMonthLabel: 'Bulan Mula (Pilihan)',
  projectEndMonthLabel: 'Bulan Tamat (Pilihan)',
  projectOngoingLabel: 'Projek ini masih berjalan',
  projectDescLabel: 'Huraian Projek (Pilihan)',
  projectDescPlaceholder: 'Jelaskan masalah yang diselesaikan, kaedah dan hasil projek.',
  projectTechLabel: 'Teknologi & Alatan',
  projectTechPlaceholder: 'cth., React, Python, PostgreSQL',
  projectUrlLabel: 'Pautan Projek (Pilihan)',
  projectUrlPlaceholder: 'https://github.com/nama-pengguna/projek',
  projectHighlightsLabel: 'Sorotan Utama',
  projectHighlightsPlaceholder: 'Taip hasil utama atau pencapaian dan klik Tambah',
  projectsEmpty: 'Belum ada rekod projek berstruktur.',

  // Section 6: Activities & Awards
  activitiesTitle: 'Kepimpinan, Kokurikulum, Anugerah & Komuniti',
  activitiesDesc:
    'Tonjolkan kepimpinan pelajar, kesukarelawanan, pertandingan, biasiswa, anugerah dan penglibatan komuniti.',
  addActivityBtn: 'Tambah Aktiviti atau Anugerah',
  editActivityTitle: 'Sunting Aktiviti atau Anugerah',
  newActivityTitle: 'Aktiviti atau Anugerah Baharu',
  activityTitleLabel: 'Tajuk Aktiviti, Peranan atau Anugerah',
  activityTitlePlaceholder: 'cth., Presiden, Persatuan Pengkomputeran UMS',
  activityCategoryLabel: 'Kategori',
  activityOrgLabel: 'Organisasi / Acara (Pilihan)',
  activityOrgPlaceholder: 'cth., Universiti Malaysia Sabah',
  activityRoleLabel: 'Jawatan / Peranan (Pilihan)',
  activityRolePlaceholder: 'cth., Pengerusi Jawatankuasa',
  activityStartMonthLabel: 'Bulan Mula (Pilihan)',
  activityEndMonthLabel: 'Bulan Tamat (Pilihan)',
  activityOngoingLabel: 'Penglibatan masih berlangsung',
  activityDescLabel: 'Huraian (Pilihan)',
  activityDescPlaceholder: 'Terangkan sumbangan atau skop penglibatan anda.',
  activityAchievementLabel: 'Pengiktirafan / Pencapaian (Pilihan)',
  activityAchievementPlaceholder: 'cth., Pingat Emas daripada 24 pasukan universiti Borneo',
  activitiesEmpty: 'Belum ada aktiviti atau anugerah ditambah.',

  // Section 7: Skills & Certifications
  coreSkillsCardTitle: 'Kemahiran Teras, Bahasa & Ringkasan Pensijilan',
  detailedCertsTitle: 'Pensijilan & Kelayakan Terperinci',
  detailedCertsDesc:
    'Rekodkan badan pengeluar, tarikh keluaran/luput serta butiran pengesahan pilihan tanpa memadamkan tag pensijilan sedia ada di atas. Muat naik dokumen tidak termasuk pada peringkat ini.',
  detailedCertsPrivacyNote:
    'ID kelayakan dan pautan pengesahan kekal untuk pemilik sahaja pada peringkat ini dan tidak dipaparkan kepada majikan atau CEDeC.',
  addCertBtn: 'Tambah Pensijilan Terperinci',
  editCertTitle: 'Sunting Pensijilan',
  newCertTitle: 'Pensijilan Baharu',
  certNameLabel: 'Nama Pensijilan',
  certNamePlaceholder: 'cth., AWS Certified Cloud Practitioner',
  certIssuerLabel: 'Organisasi Pengeluar',
  certIssuerPlaceholder: 'cth., Amazon Web Services',
  certIssueMonthLabel: 'Bulan Dikeluarkan',
  certExpiryMonthLabel: 'Bulan Luput (Pilihan)',
  certNoExpiryHint: 'Biarkan tarikh luput kosong jika pensijilan ini tiada tempoh luput.',
  certCredentialIdLabel: 'ID Kelayakan (Pilihan)',
  certCredentialIdPlaceholder: 'cth., AWS-CCP-2026-001',
  certCredentialUrlLabel: 'Pautan Pengesahan (Pilihan)',
  certCredentialUrlPlaceholder: 'https://www.credly.com/badges/contoh',
  certsEmpty: 'Belum ada rekod pensijilan terperinci.',

  // Section 8: Professional Links
  linksCardTitle: 'Portfolio & Profil Profesional',
  linksPrivacyNote:
    'Pautan LinkedIn, GitHub dan pautan profesional tambahan kekal untuk pemilik sahaja pada peringkat ini dan hanya menerima alamat web http:// atau https:// yang sah.',
  linkedinUrlLabel: 'Pautan Profil LinkedIn (Pilihan)',
  linkedinUrlPlaceholder: 'https://www.linkedin.com/in/nama-anda',
  githubUrlLabel: 'Pautan Profil GitHub (Pilihan)',
  githubUrlPlaceholder: 'https://github.com/nama-pengguna',
  otherLinksTitle: 'Pautan Profesional Tambahan',
  otherLinksDesc: 'Tambah sehingga 3 pautan tambahan seperti laman web peribadi, profil penyelidikan atau portfolio reka bentuk.',
  addLinkBtn: 'Tambah Pautan',
  editLinkTitle: 'Sunting Pautan',
  newLinkTitle: 'Pautan Baharu',
  linkLabelField: 'Label Pautan',
  linkLabelPlaceholder: 'cth., Laman Web Peribadi / Portfolio Penyelidikan',
  linkUrlField: 'Alamat URL',
  linkUrlPlaceholder: 'https://contoh.com/portfolio',
  linksEmpty: 'Belum ada pautan profesional tambahan.',
  openLinkAria: 'Buka {label} dalam tab baharu',

  // Section 9: Private Professional References
  referencesPrivateBannerTitle: 'Peribadi Sepenuhnya · Hanya Anda Boleh Melihatnya',
  referencesPrivateBannerBody:
    'Rujukan profesional disimpan dalam rekod profil peribadi anda dan TIDAK PERNAH dipaparkan dalam carian majikan, rujukan majikan, direktori CEDeC, eksport CSV, analitik atau pratonton resume semasa (yang kekal “Rujukan tersedia atas permintaan”).',
  referencesConsentNoticeTitle: 'Kebenaran Perujuk Diperlukan',
  referencesConsentNoticeBody:
    'Sebelum menyimpan butiran peribadi sesiapa, anda mesti mendapatkan kebenaran jelas daripada perujuk untuk disenaraikan. Pengesahan anda hanya merekodkan perakuan pengguna dan bukan pengesahan bebas oleh SaHARA. Jika kebenaran ditarik balik, padamkan rujukan tersebut dengan segera.',
  addReferenceBtn: 'Tambah Rujukan Profesional',
  editReferenceTitle: 'Sunting Rujukan Profesional',
  newReferenceTitle: 'Rujukan Profesional Baharu',
  refNameLabel: 'Nama Penuh Perujuk',
  refNamePlaceholder: 'cth., Dr. Elena Lim (Contoh Rekaan)',
  refPositionLabel: 'Jawatan / Gelaran',
  refPositionPlaceholder: 'cth., Pensyarah Kanan',
  refOrgLabel: 'Organisasi / Institusi',
  refOrgPlaceholder: 'cth., Universiti Malaysia Sabah',
  refRelationshipLabel: 'Hubungan dengan Anda',
  refRelationshipPlaceholder: 'cth., Penyelia Akademik',
  refRelationshipSuggestionsLabel: 'Cadangan hubungan:',
  refRelLecturer: 'Pensyarah',
  refRelAcademicSupervisor: 'Penyelia akademik',
  refRelInternshipSupervisor: 'Penyelia latihan industri',
  refRelPreviousEmployer: 'Bekas majikan',
  refRelMentor: 'Mentor profesional',
  refEmailLabel: 'E-mel Perujuk (Pilihan)',
  refEmailPlaceholder: 'cth., perujuk@contoh.invalid',
  refPhoneLabel: 'Telefon Perujuk (Pilihan)',
  refPhonePlaceholder: 'cth., 088-0000101',
  refConsentCheckboxLabel:
    'Saya mengesahkan bahawa saya telah memperoleh kebenaran jelas daripada perujuk ini untuk menyimpan butiran mereka secara peribadi dalam akaun SaHARA saya.',
  refConsentReconfirmNote:
    'Oleh kerana anda telah mengubah identiti atau maklumat hubungan perujuk ini, sila tandakan semula kotak di atas untuk mengesahkan kebenaran sebelum menyimpan.',
  refConsentRecordedLabel: 'Kebenaran diperakui pada {date}',
  refConsentPendingServer: 'Cap masa pelayan akan direkodkan semasa disimpan',
  referencesEmpty:
    'Tiada rujukan profesional disimpan. Bahagian ini adalah pilihan sepenuhnya—resume anda akan menggunakan tetapan lalai “Rujukan tersedia atas permintaan”.',

  // Common repeatable controls & month/year picker
  entriesCount: '{count} / {max} rekod',
  limitReachedHint: 'Had maksimum {max} rekod telah dicapai. Padam satu rekod untuk menambah yang baharu.',
  addItemBtn: 'Tambah',
  applyEntryBtn: 'Selesai',
  cancelEntryBtn: 'Batal',
  editBtn: 'Sunting',
  removeBtn: 'Padam',
  clearDateBtn: 'Kosongkan',
  monthPlaceholder: 'Bulan',
  yearPlaceholder: 'Tahun',
  presentLabel: 'Kini',
  ongoingLabel: 'Sedang Berjalan',
  confirmRemoveTitle: 'Padam rekod ini?',
  confirmRemoveDesc: 'Adakah anda pasti mahu memadam “{label}”? Anda masih boleh membatalkan perubahan belum disimpan sebelum menyimpan bahagian ini.',
  confirmRemoveRefDesc: 'Adakah anda pasti mahu memadam perujuk “{label}”? Klik Simpan Rujukan Peribadi selepas ini untuk mengekalkan pemadaman.',
  confirmRemoveAction: 'Padam Rekod',
  confirmCancelAction: 'Kekalkan Rekod',

  // Month names
  months: [
    'Januari',
    'Februari',
    'Mac',
    'April',
    'Mei',
    'Jun',
    'Julai',
    'Ogos',
    'September',
    'Oktober',
    'November',
    'Disember',
  ],

  // Inline validation messages
  errRequiredField: 'Ruangan ini wajib diisi.',
  errMaxLength: 'Tidak boleh melebihi {max} aksara.',
  errMonthIncomplete: 'Sila pilih bulan dan tahun bersama, atau kosongkan kedua-duanya.',
  errStartMonthRequired: 'Bulan dan tahun mula wajib diisi.',
  errEndMonthRequired: 'Bulan dan tahun tamat wajib diisi melainkan masih berlangsung.',
  errEndBeforeStart: 'Tarikh tamat tidak boleh lebih awal daripada tarikh mula.',
  errExpiryBeforeIssue: 'Tarikh luput tidak boleh lebih awal daripada tarikh dikeluarkan.',
  errCgpaPairRequired: 'Masukkan kedua-dua PNGK dan skala pemarkahan bersama, atau kosongkan kedua-duanya.',
  errCgpaInvalidNumber: 'PNGK dan skala pemarkahan mestilah nombor yang sah.',
  errCgpaDecimalPrecision: 'Gunakan sehingga 2 tempat perpuluhan sahaja (contohnya, 3.65 daripada 4.00).',
  errCgpaRange: 'PNGK mestilah antara 0 hingga skala pemarkahan dipilih (maksimum 100).',
  errInvalidUrl: 'Masukkan alamat web yang sah bermula dengan https:// atau http://.',
  errInvalidEmail: 'Sila masukkan alamat e-mel yang sah atau biarkan kosong.',
  errRefConsentRequired: 'Anda mesti mengesahkan bahawa perujuk ini telah memberi kebenaran sebelum menyimpan.',
  errItemMaxLength: 'Setiap item tidak boleh melebihi {max} aksara.',
  errItemLimitReached: 'Had maksimum {max} item telah dicapai.',
  errSensitiveIdBlocked: 'Jangan masukkan nombor MyKad atau kad pengenalan di mana-mana ruangan profil anda.',
};
