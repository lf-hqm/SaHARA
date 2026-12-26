export const RESUME_BUILDER_EN = {
  kicker: 'Résumé Builder',
  title: 'Reusable Graduate/Student Résumé',
  subtitle:
    'Automatically populated from your saved profile. Choose from eight professional templates and print or save as PDF from your browser.',
  editProfileBtn: 'Edit Profile',
  printBtn: 'Print / Save as PDF',
  printHint: 'Tip: Use Print / Save as PDF in your browser and select A4 paper for crisp results.',
  selectorTitle: 'Choose a Résumé Template',
  selectorAria: 'Select a résumé template',
  selectedBadge: 'Selected',
  activeTemplateLabel: 'Active template:',
  layoutSingleLabel: 'Single column',
  layoutTwoColumnLabel: 'Two columns',
  loadingExtended: 'Loading your full profile details for the résumé preview…',
  extendedErrorTitle: 'Could not load extended profile details',
  extendedErrorBody:
    'Your work experience, projects, education history, links, or activities could not be loaded right now. Retry to ensure your résumé is complete before printing.',
  retryBtn: 'Retry Loading',
  printBlockedErrorHint:
    'The Print button is disabled and partial previews are excluded from print output until extended profile details load successfully.',
  printIncompleteTitle: 'Incomplete Résumé — Not Ready to Print',
  printIncompleteBody:
    'Your extended profile details (work experience, projects, education history, links, or activities) could not be loaded. Return to SaHARA, retry loading your full profile, and print again once complete.',
  printIncompleteLoadingBody:
    'Your full profile details are still loading in SaHARA. Wait for the preview to finish loading before printing.',
  showPartialPreviewBtn: 'Preview saved core details only',
  hidePartialPreviewBtn: 'Hide partial preview',
  partialPreviewBanner:
    'Incomplete preview — showing saved core profile details only because extended profile details failed to load. This partial preview is excluded from printing; retry above before printing.',
  emptyProfileTitle: 'Complete your profile to build your résumé',
  emptyProfileBody:
    'Add your name, education, skills, or projects in My Profile and they will appear here automatically across all eight templates.',
  goToProfileBtn: 'Go to My Profile',
  previewAria: 'Live résumé preview',
  referencesNotice: 'Private professional references are kept confidential and are never displayed here.',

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
    'Diisi secara automatik daripada profil tersimpan anda. Pilih daripada lapan templat profesional dan cetak atau simpan sebagai PDF melalui pelayar anda.',
  editProfileBtn: 'Sunting Profil',
  printBtn: 'Cetak / Simpan sebagai PDF',
  printHint:
    'Tip: Gunakan Cetak / Simpan sebagai PDF dalam pelayar anda dan pilih kertas A4 untuk hasil yang kemas.',
  selectorTitle: 'Pilih Templat Resume',
  selectorAria: 'Pilih templat resume',
  selectedBadge: 'Dipilih',
  activeTemplateLabel: 'Templat aktif:',
  layoutSingleLabel: 'Satu lajur',
  layoutTwoColumnLabel: 'Dua lajur',
  loadingExtended: 'Memuatkan butiran penuh profil anda untuk pratonton resume…',
  extendedErrorTitle: 'Tidak dapat memuatkan butiran profil lanjutan',
  extendedErrorBody:
    'Pengalaman kerja, projek, sejarah pendidikan, pautan, atau aktiviti anda tidak dapat dimuatkan buat masa ini. Cuba lagi supaya resume anda lengkap sebelum dicetak.',
  retryBtn: 'Cuba Muat Semula',
  printBlockedErrorHint:
    'Butang Cetak dinyahdayakan dan pratonton separa dikecualikan daripada output cetakan sehingga butiran profil lanjutan berjaya dimuatkan.',
  printIncompleteTitle: 'Resume Tidak Lengkap — Belum Sedia Dicetak',
  printIncompleteBody:
    'Butiran profil lanjutan anda (pengalaman kerja, projek, sejarah pendidikan, pautan, atau aktiviti) tidak dapat dimuatkan. Kembali ke SaHARA, cuba muat semula profil penuh anda, dan cetak semula apabila lengkap.',
  printIncompleteLoadingBody:
    'Butiran penuh profil anda masih dimuatkan dalam SaHARA. Sila tunggu pratonton selesai dimuatkan sebelum mencetak.',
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
    'Rujukan profesional peribadi disimpan secara sulit dan tidak pernah dipaparkan di sini.',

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
