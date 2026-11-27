// Configuration-driven template system. Every template is a plain JS object; build() returns its element list.
let n = 0;
export const uid = () => 'e' + Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);
const base = { opacity: 1, rotation: 0, visible: true, locked: false };
export const txt = (text, x, y, w, h, o = {}) => ({ id: uid(), type: 'text', x, y, w, h, text, color: '#1b1b2f', fontSize: 14, fontWeight: '400', fontStyle: 'normal', fontFamily: 'System', align: 'left', ...base, ...o });
export const shp = (x, y, w, h, bg, o = {}) => ({ id: uid(), type: 'shape', x, y, w, h, bg, radius: 0, borderWidth: 0, borderColor: '#000000', shadow: false, ...base, ...o });
export const img = (x, y, w, h, o = {}) => ({ id: uid(), type: 'image', x, y, w, h, uri: null, radius: 0, borderWidth: 0, borderColor: '#ffffff', shadow: false, ...base, ...o });

export const APPS = [
  { key: 'resume', title: 'Resume Builder', icon: 'document-text', color: '#5B5BD6', desc: 'Professional resumes, export as PDF (A4 / Letter)' },
  { key: 'card', title: 'Business Card Maker', icon: 'card', color: '#0F766E', desc: 'Professional cards, export as PNG / JPEG' },
  { key: 'invite', title: 'Invitations & Greetings', icon: 'gift', color: '#DB2777', desc: 'Wedding, Nikkah, Eid, birthday and more' },
];

/* ============================ RESUME ============================ */
const W = 595, H = 842;
const R = {
  name: 'Your Name', title: 'Professional Title',
  contact: 'you@email.com\n+92 300 0000000\nCity, Country', line: 'you@email.com  •  +92 300 0000000  •  City, Country',
  summary: 'Motivated professional with hands-on experience building reliable products. Tap to edit this summary and describe your strengths.',
  exp: 'Company Name — Role (2023–Present)\n• Describe your key responsibility\n• Add a measurable result\n\nCompany Name — Role (2021–2023)\n• Describe your key responsibility',
  edu: 'University Name\nBS Computer Science (2021–2025)',
  skills: 'JavaScript • React • Node.js\nMongoDB • Git • REST APIs', proj: 'Project Name — what you built, the tech used and the result.\nProject Name — short description.',
  cert: 'Certification Name — Issuer (2025)', lang: 'English • Urdu', ach: 'Add an award or achievement here.',
};
const sec = (x, y, w, title, body, bh, hc, bc, f = 'System', accentStyle = 0, accentColor = '#F3F4F6') => {
  const sectionId = uid();
  const headingX = accentStyle === 1 ? x + 9 : accentStyle === 2 ? x + 8 : accentStyle === 3 ? x + 16 : x;
  const headingW = w - (headingX - x);
  const accents = accentStyle === 1
    ? [{ ...shp(x, y + 1, 3, 14, hc), sectionId, sectionRole: 'decoration' }]
    : accentStyle === 2
      ? [{ ...shp(x, y, w, 18, accentColor, { radius: 4 }), sectionId, sectionRole: 'decoration' }]
      : accentStyle === 3
        ? [{ ...shp(x, y + 4, 9, 9, hc, { radius: 5 }), sectionId, sectionRole: 'decoration' }]
        : [];
  return [
    ...accents,
    { ...txt(title.toUpperCase(), headingX, y, headingW, 18, { fontSize: 12, fontWeight: '700', color: hc, fontFamily: f }), sectionId, sectionRole: 'heading' },
    { ...shp(x, y + 19, w, 1.5, hc, { opacity: 0.5 }), sectionId, sectionRole: 'divider' },
    { ...txt(body, x, y + 26, w, bh, { fontSize: 11, color: bc, fontFamily: f }), sectionId, sectionRole: 'body' },
  ];
};
const resumePalettes = [
  { n: 'Ocean', pri: '#1F4E79', sec: '#E8F0F8', txt: '#222222' }, { n: 'Emerald', pri: '#0B6E4F', sec: '#E6F4EE', txt: '#222222' },
  { n: 'Crimson', pri: '#9B1D20', sec: '#FBEAEA', txt: '#222222' }, { n: 'Mono', pri: '#222222', sec: '#EFEFEF', txt: '#333333' },
];

const RESUME_HEADER_NAMES = [
  'Clean Header', 'Executive Band', 'Profile Split', 'Centered Classic', 'Contact Panel',
  'Side Banner', 'Portrait Header', 'Editorial Serif', 'Contact Rail', 'Modern Masthead',
  'ATS Standard', 'ATS Centered', 'ATS Compact', 'ATS Text First', 'ATS Serif',
];
const RESUME_BODY_NAMES = [
  'Chronological', 'Skill Sidebar', 'Education & Experience Columns', 'Academic Structure', 'Skills-First Executive',
  'Balanced Columns', 'Profile Rail', 'Experience Timeline', 'Education Focus',
  'Project Portfolio', 'Executive Split', 'Compact Grid', 'Consulting Layout',
  'Experience First', 'Modern Columns',
];
const RESUME_ATS_BODY_NAMES = [
  'Chronological', 'Skills First', 'Education First', 'Technical Skills First', 'Experience First',
];
const RESUME_SECTION_COPY = {
  profile: ['Profile', R.summary],
  experience: ['Experience', R.exp],
  education: ['Education', R.edu],
  projects: ['Projects', R.proj],
  skills: ['Skills', R.skills],
  certifications: ['Certifications', R.cert],
  languages: ['Languages', R.lang],
  achievements: ['Achievements', R.ach],
};
const RESUME_SINGLE_COLUMN_ORDERS = [
  ['profile', 'experience', 'education', 'projects', 'skills', 'certifications', 'languages', 'achievements'],
  ['profile', 'skills', 'experience', 'projects', 'education', 'certifications', 'languages', 'achievements'],
  ['education', 'profile', 'experience', 'projects', 'skills', 'certifications', 'languages', 'achievements'],
  ['profile', 'skills', 'projects', 'experience', 'certifications', 'education', 'languages', 'achievements'],
  ['profile', 'experience', 'achievements', 'education', 'skills', 'projects', 'certifications', 'languages'],
];
const RESUME_SINGLE_COLUMN_HEIGHTS = [
  { profile: 43, experience: 112, education: 38, projects: 58, skills: 34, certifications: 32, languages: 24, achievements: 28 },
  { profile: 48, experience: 105, education: 40, projects: 62, skills: 42, certifications: 32, languages: 24, achievements: 28 },
  { profile: 42, experience: 106, education: 46, projects: 64, skills: 32, certifications: 32, languages: 24, achievements: 28 },
  { profile: 42, experience: 110, education: 40, projects: 66, skills: 40, certifications: 32, languages: 24, achievements: 28 },
  { profile: 42, experience: 118, education: 38, projects: 54, skills: 34, certifications: 32, languages: 24, achievements: 28 },
];

function getResumeCompositionIndex(templateIndex, category) {
  const atsStart = 45;
  if (category === 'ATS-Friendly') {
    const atsVariant = templateIndex - atsStart;
    return { header: 10 + atsVariant, body: atsVariant, ats: true };
  }
  const regularIndex = templateIndex > atsStart + 4 ? templateIndex - 5 : templateIndex;
  return {
    header: Math.floor(regularIndex / RESUME_BODY_NAMES.length),
    body: regularIndex % RESUME_BODY_NAMES.length,
    ats: false,
  };
}

function getResumeCompositionName(templateIndex, category) {
  const composition = getResumeCompositionIndex(templateIndex, category);
  const bodyName = composition.ats
    ? RESUME_ATS_BODY_NAMES[composition.body]
    : RESUME_BODY_NAMES[composition.body];
  return `${RESUME_HEADER_NAMES[composition.header]} / ${bodyName}`;
}

function resumeText(text, x, y, w, h, options = {}) {
  const fontSize = options.fontSize || 11;
  return txt(text, x, y, w, h, {
    fontSize,
    lineHeight: Math.ceil(fontSize * 1.16),
    autoFit: true,
    minimumFontScale: 0.82,
    color: '#252B33',
    align: 'left',
    ...options,
  });
}

function buildResumeHeader(header, palette) {
  const elements = [];
  const accent = palette.pri;
  const muted = palette.txt || '#3F4650';
  const white = '#FFFFFF';
  const name = (x, y, w, h, options = {}) => elements.push(resumeText(R.name, x, y, w, h, {
    fontSize: 34,
    fontWeight: '700',
    color: accent,
    ...options,
  }));
  const title = (x, y, w, h, options = {}) => elements.push(resumeText(R.title, x, y, w, h, {
    fontSize: 16,
    color: muted,
    ...options,
  }));
  const contact = (x, y, w, h, value = R.line, options = {}) => elements.push(resumeText(value, x, y, w, h, {
    fontSize: 10,
    color: muted,
    ...options,
  }));

  if (header === 0) {
    elements.push(shp(0, 0, W, 6, accent));
    name(40, 28, 395, 44);
    title(40, 76, 395, 25);
    contact(40, 110, 410, 22);
    elements.push(img(474, 28, 82, 82, { radius: 41, borderWidth: 2, borderColor: palette.sec }));
    elements.push(shp(40, 143, 515, 1.5, palette.sec));
  } else if (header === 1) {
    elements.push(shp(0, 0, W, 148, accent));
    name(38, 27, 397, 44, { color: white });
    title(38, 76, 397, 24, { color: white });
    contact(38, 111, 410, 22, R.line, { color: white });
    elements.push(img(474, 28, 82, 82, { radius: 41, borderWidth: 2, borderColor: white }));
  } else if (header === 2) {
    elements.push(shp(0, 0, 16, 148, accent));
    elements.push(img(42, 34, 76, 76, { radius: 38, borderWidth: 2, borderColor: palette.sec }));
    name(140, 27, 415, 44);
    title(140, 76, 415, 24);
    contact(140, 109, 415, 22);
    elements.push(shp(40, 145, 515, 1.5, palette.sec));
  } else if (header === 3) {
    name(40, 26, 515, 43, { align: 'center', fontSize: 32 });
    title(40, 73, 515, 24, { align: 'center' });
    contact(50, 105, 495, 22, R.line, { align: 'center' });
    elements.push(shp(255, 139, 85, 2, accent));
  } else if (header === 4) {
    name(40, 29, 300, 44, { fontSize: 33 });
    title(40, 78, 300, 25);
    elements.push(shp(362, 30, 1.5, 95, palette.sec));
    contact(380, 40, 175, 78, R.contact);
  } else if (header === 5) {
    elements.push(shp(0, 0, 154, 150, accent));
    name(24, 28, 106, 73, { color: white, align: 'center', fontSize: 27 });
    title(180, 34, 375, 26, { fontSize: 18, fontWeight: '600', color: accent });
    contact(180, 72, 375, 70, R.contact, { fontSize: 9.5 });
  } else if (header === 6) {
    elements.push(img(40, 30, 86, 86, { radius: 43, borderWidth: 2, borderColor: accent }));
    name(148, 29, 407, 44, { fontSize: 32 });
    title(148, 76, 407, 24);
    contact(148, 109, 407, 22);
    elements.push(shp(40, 145, 515, 2, accent));
  } else if (header === 7) {
    name(40, 25, 515, 45, { fontFamily: 'Serif', fontSize: 36, fontWeight: '600' });
    title(40, 75, 515, 24, { fontFamily: 'Serif', fontStyle: 'italic' });
    contact(40, 108, 515, 22, R.line, { fontFamily: 'Serif', fontSize: 10 });
    elements.push(shp(40, 143, 515, 1.5, accent));
  } else if (header === 8) {
    name(40, 29, 312, 44, { fontSize: 32 });
    title(40, 78, 312, 24);
    elements.push(shp(374, 28, 1.5, 94, accent));
    contact(395, 35, 160, 82, R.contact);
  } else if (header === 9) {
    elements.push(shp(0, 0, W, 160, palette.sec));
    elements.push(shp(0, 0, 14, 160, accent));
    name(42, 27, 505, 44, { fontSize: 33 });
    title(42, 75, 505, 24);
    contact(42, 110, 505, 22);
  } else {
    const atsStyles = [
      { y: 25, align: 'left', font: 'System', size: 34, weight: '700' },
      { y: 28, align: 'center', font: 'Serif', size: 33, weight: '700' },
      { y: 24, align: 'left', font: 'System', size: 31, weight: '800' },
      { y: 28, align: 'left', font: 'Serif', size: 35, weight: '600' },
      { y: 22, align: 'center', font: 'System', size: 32, weight: '700' },
    ];
    const style = atsStyles[header - 10];
    name(40, style.y, 515, 45, {
      align: style.align,
      fontFamily: style.font,
      fontSize: style.size,
      fontWeight: style.weight,
      color: '#20252C',
    });
    title(40, style.y + 48, 515, 23, { align: style.align, color: '#343A42' });
    contact(40, style.y + 80, 515, 22, R.line, { align: style.align, fontSize: 9.5, color: '#414750' });
  }
  return elements;
}

function buildResumeComposition(templateIndex, category, palette) {
  const profile = getResumeCompositionIndex(templateIndex, category);
  const elements = buildResumeHeader(profile.header, palette);
  const primary = palette.pri;
  const bodyColor = palette.txt || '#30363D';
  const addSection = (key, x, y, width, bodyHeight, options = {}) => {
    const [label, body] = RESUME_SECTION_COPY[key];
    const font = options.fontFamily || 'System';
    const accentStyle = profile.ats ? 0 : (templateIndex + profile.body) % 4;
    const section = sec(
      x,
      y,
      width,
      label,
      body,
      bodyHeight,
      primary,
      bodyColor,
      font,
      accentStyle,
      palette.sec,
    );
    return section.map((element) => {
      if (element.type !== 'text') return element;
      const heading = element.sectionRole === 'heading';
      const fontSize = heading ? (options.headingSize || 11.5) : (options.bodySize || 10);
      return {
        ...element,
        fontSize,
        lineHeight: Math.ceil(fontSize * 1.18),
        autoFit: true,
        minimumFontScale: 0.82,
      };
    });
  };
  const addStack = (keys, x, y, width, heights, gap = 7, options = {}) => {
    let cursor = y;
    for (const key of keys) {
      const bodyHeight = heights[key];
      elements.push(...addSection(key, x, cursor, width, bodyHeight, options));
      cursor += bodyHeight + 26 + gap;
    }
    return cursor;
  };
  const start = profile.header >= 10 ? 150 : 164;
  const narrowHeights = {
    profile: 42, experience: 104, education: 38, projects: 57,
    skills: 34, certifications: 31, languages: 24, achievements: 28,
  };
  const fullWidth = 515;
  const leftX = 40;
  const rightX = 390;
  const leftWidth = 330;
  const rightWidth = 165;
  const addFull = (key, y, bodyHeight, options) => elements.push(...addSection(key, 40, y, fullWidth, bodyHeight, options));
  const addRule = (x, y, ruleHeight, color = palette.sec) => elements.push(shp(x, y, 1.5, ruleHeight, color));

  if (profile.ats || profile.body === 0) {
    addStack(
      RESUME_SINGLE_COLUMN_ORDERS[profile.ats ? profile.body : 0],
      40,
      start,
      515,
      RESUME_SINGLE_COLUMN_HEIGHTS[profile.ats ? profile.body : 0],
      5,
      { bodySize: 10.2 },
    );
    return elements;
  }

  if (profile.body === 1) {
    elements.push(shp(24, start - 8, 184, 638, palette.sec, { radius: 8 }));
    addStack(['profile', 'skills', 'certifications', 'languages'], 42, start, 148,
      { ...narrowHeights, profile: 80, skills: 58, certifications: 50, languages: 36 }, 12,
      { bodySize: 9.4 });
    addStack(['experience', 'projects', 'education', 'achievements'], 232, start, 323,
      { ...narrowHeights, experience: 154, projects: 88, education: 52, achievements: 40 }, 16,
      { bodySize: 10.2 });
    return elements;
  }
  if (profile.body === 2) {
    addFull('profile', start, 46, { bodySize: 10.2 });
    const columnsY = start + 80;
    addRule(53, columnsY + 9, 556, primary);
    addStack(['education', 'skills', 'languages'], 72, columnsY, 220,
      { ...narrowHeights, education: 54, skills: 60, languages: 38 }, 16);
    addStack(['experience', 'projects', 'certifications', 'achievements'], 320, columnsY, 235,
      { ...narrowHeights, experience: 154, projects: 92, certifications: 48, achievements: 40 }, 16);
    return elements;
  }
  if (profile.body === 3) {
    addFull('education', start, 48, { bodySize: 10.2 });
    const experienceY = start + 82;
    addFull('experience', experienceY, 126, { bodySize: 10.2 });
    const columnsY = experienceY + 160;
    addStack(['profile', 'skills', 'languages'], leftX, columnsY, 245,
      { ...narrowHeights, profile: 60, skills: 58, languages: 36 }, 13);
    addStack(['projects', 'certifications', 'achievements'], 310, columnsY, 245,
      { ...narrowHeights, projects: 96, certifications: 48, achievements: 42 }, 13);
    return elements;
  }
  if (profile.body === 4) {
    addFull('skills', start, 54, { bodySize: 10.2 });
    const columnsY = start + 88;
    addStack(['experience', 'projects', 'education'], leftX, columnsY, 315,
      { ...narrowHeights, experience: 156, projects: 92, education: 56 }, 15);
    addStack(['profile', 'certifications', 'languages', 'achievements'], 390, columnsY, 165,
      { ...narrowHeights, profile: 82, certifications: 50, languages: 38, achievements: 42 }, 15,
      { bodySize: 9.5 });
    addRule(372, columnsY, 520, palette.sec);
    return elements;
  }

  const mode = profile.body;

  if (mode === 5) {
    addFull('profile', start, 46, { bodySize: 10.2 });
    const columnsY = start + 80;
    addStack(['experience', 'projects', 'achievements'], leftX, columnsY, leftWidth,
      { ...narrowHeights, experience: 128, projects: 78, achievements: 36 }, 12);
    addStack(['education', 'skills', 'certifications', 'languages'], rightX, columnsY, rightWidth,
      { ...narrowHeights, education: 50, skills: 45, certifications: 42, languages: 28 }, 12, { bodySize: 9.7 });
  } else if (mode === 6) {
    elements.push(shp(24, start - 8, 184, 638, palette.sec, { radius: 8 }));
    addStack(['skills', 'education', 'certifications', 'languages', 'achievements'], 42, start, 148,
      { ...narrowHeights, skills: 58, education: 54, certifications: 50, languages: 36, achievements: 38 }, 10,
      { bodySize: 9.4 });
    addStack(['profile', 'experience', 'projects'], 232, start, 323,
      { ...narrowHeights, profile: 58, experience: 154, projects: 92 }, 16,
      { bodySize: 10.2 });
  } else if (mode === 7) {
    addFull('profile', start, 43, { bodySize: 10.2 });
    const columnsY = start + 77;
    addRule(53, columnsY + 9, 556, primary);
    addStack(['experience', 'projects', 'education'], 72, columnsY, 300,
      { ...narrowHeights, experience: 142, projects: 82, education: 50 }, 16);
    addStack(['skills', 'certifications', 'languages', 'achievements'], 398, columnsY, 157,
      { ...narrowHeights, skills: 54, certifications: 46, languages: 34, achievements: 40 }, 16,
      { bodySize: 9.5 });
  } else if (mode === 8) {
    addFull('education', start, 48, { bodySize: 10.2 });
    const columnsY = start + 82;
    addStack(['profile', 'experience', 'projects'], leftX, columnsY, leftWidth,
      { ...narrowHeights, profile: 50, experience: 142, projects: 84 }, 12);
    addStack(['skills', 'certifications', 'languages', 'achievements'], rightX, columnsY, rightWidth,
      { ...narrowHeights, skills: 52, certifications: 44, languages: 30, achievements: 40 }, 12,
      { bodySize: 9.5 });
  } else if (mode === 9) {
    addFull('profile', start, 50, { bodySize: 10.2 });
    const columnsY = start + 84;
    addStack(['experience', 'education', 'achievements'], leftX, columnsY, 300,
      { ...narrowHeights, experience: 148, education: 52, achievements: 38 }, 14);
    addStack(['projects', 'skills', 'certifications', 'languages'], 366, columnsY, 189,
      { ...narrowHeights, projects: 88, skills: 48, certifications: 42, languages: 30 }, 14,
      { bodySize: 9.7 });
    addRule(352, columnsY, 530, palette.sec);
  } else if (mode === 10) {
    elements.push(shp(408, start - 8, 163, 638, palette.sec, { radius: 8 }));
    addStack(['experience', 'projects', 'education'], leftX, start, 338,
      { ...narrowHeights, experience: 150, projects: 88, education: 52 }, 17);
    addStack(['profile', 'skills', 'certifications', 'languages', 'achievements'], 426, start, 127,
      { ...narrowHeights, profile: 76, skills: 54, certifications: 50, languages: 36, achievements: 40 }, 12,
      { bodySize: 9.2 });
  } else if (mode === 11) {
    addFull('profile', start, 44, { bodySize: 10.2 });
    const columnsY = start + 78;
    addStack(['projects', 'skills', 'achievements'], leftX, columnsY, 245,
      { ...narrowHeights, projects: 90, skills: 60, achievements: 40 }, 14);
    addStack(['education', 'experience', 'certifications', 'languages'], 310, columnsY, 245,
      { ...narrowHeights, education: 50, experience: 138, certifications: 44, languages: 30 }, 14);
    addRule(290, columnsY, 500, palette.sec);
  } else if (mode === 12) {
    addFull('profile', start, 47, { bodySize: 10.2 });
    const columnsY = start + 81;
    addStack(['education', 'skills', 'certifications', 'achievements'], leftX, columnsY, 215,
      { ...narrowHeights, education: 58, skills: 58, certifications: 48, achievements: 42 }, 15);
    addStack(['experience', 'projects', 'languages'], 282, columnsY, 273,
      { ...narrowHeights, experience: 164, projects: 94, languages: 36 }, 15);
    addRule(265, columnsY, 520, palette.sec);
  } else if (mode === 13) {
    addFull('experience', start, 130, { bodySize: 10.2 });
    const columnsY = start + 164;
    addStack(['profile', 'education', 'skills', 'languages'], leftX, columnsY, 250,
      { ...narrowHeights, profile: 52, education: 52, skills: 54, languages: 34 }, 13);
    addStack(['projects', 'certifications', 'achievements'], 320, columnsY, 235,
      { ...narrowHeights, projects: 104, certifications: 50, achievements: 46 }, 13);
    addRule(302, columnsY, 420, palette.sec);
  } else {
    addFull('profile', start, 45, { bodySize: 10.2 });
    const columnsY = start + 79;
    addStack(['experience', 'education', 'certifications'], leftX, columnsY, 285,
      { ...narrowHeights, experience: 160, education: 56, certifications: 48 }, 15);
    addStack(['skills', 'projects', 'languages', 'achievements'], 355, columnsY, 200,
      { ...narrowHeights, skills: 60, projects: 98, languages: 36, achievements: 44 }, 15);
    addRule(338, columnsY, 520, palette.sec);
  }
  return elements;
}

function polishResumeElements(elements, width, height) {
  return elements.map((element) => {
    const next = { ...element };
    next.w = Math.max(1, Math.min(width, next.w));
    next.h = Math.max(1, Math.min(height, next.h));
    next.x = Math.max(0, Math.min(width - next.w, next.x));
    next.y = Math.max(0, Math.min(height - next.h, next.y));
    if (next.type === 'text') {
      next.autoFit = true;
      next.minimumFontScale = 0.82;
      next.lineHeight = next.lineHeight || Math.ceil(next.fontSize * 1.18);
    }
    return next;
  });
}

/* ========================= BUSINESS CARDS ========================= */
const B = { name: 'Your Name', role: 'Designation', company: 'Company Name', phone: '+92 300 0000000', email: 'you@company.com', web: 'www.company.com', addr: 'City, Country', social: '@yourhandle' };
const info = B.phone + '\n' + B.email + '\n' + B.web + '\n' + B.addr;
const cardLayouts = [
  { name: 'Split', w: 350, h: 200, bg: (P) => P.bg, build: (P) => [
    shp(0, 0, 112, 200, P.pri), img(21, 28, 70, 70, { radius: 35, borderWidth: 2, borderColor: '#ffffff' }),
    txt(B.company, 12, 112, 88, 54, { fontSize: 11, fontWeight: '700', color: '#ffffff', align: 'center' }),
    txt(B.name, 132, 24, 198, 30, { fontSize: 20, fontWeight: '700', color: P.pri }),
    txt(B.role, 132, 56, 198, 20, { fontSize: 12, color: '#444444' }),
    shp(132, 84, 44, 2, P.sec),
    txt(info, 132, 96, 198, 64, { fontSize: 10, color: '#333333' }),
    txt(B.social, 132, 174, 198, 16, { fontSize: 9, fontWeight: '700', color: P.pri }),
  ] },
  { name: 'Minimal Center', w: 350, h: 200, bg: (P) => P.bg, build: (P) => [
    txt(B.company.toUpperCase(), 24, 18, 302, 18, { fontSize: 9, color: P.pri, align: 'center', fontWeight: '700' }),
    txt(B.name, 24, 46, 302, 36, { fontSize: 24, fontFamily: 'Serif', fontWeight: '700', color: '#111111', align: 'center' }),
    txt(B.role, 24, 82, 302, 20, { fontSize: 12, color: '#555555', align: 'center' }),
    shp(155, 108, 40, 2, P.pri),
    txt(B.phone + '  •  ' + B.email, 24, 122, 302, 24, { fontSize: 9, color: '#333333', align: 'center' }),
    txt(B.web + '  •  ' + B.addr, 24, 150, 302, 24, { fontSize: 9, color: '#333333', align: 'center' }),
  ] },
  { name: 'Corporate Bar', w: 350, h: 200, bg: () => '#ffffff', build: (P) => [
    shp(0, 0, 350, 56, P.pri),
    txt(B.company, 16, 14, 214, 28, { fontSize: 15, fontWeight: '700', color: '#ffffff' }),
    img(274, 18, 58, 58, { radius: 29, borderWidth: 3, borderColor: '#ffffff' }),
    txt(B.name, 16, 68, 242, 28, { fontSize: 18, fontWeight: '700', color: P.pri }),
    txt(B.role, 16, 98, 242, 18, { fontSize: 11, color: '#444444' }),
    txt(info, 16, 124, 318, 58, { fontSize: 9, color: '#333333' }),
    shp(0, 190, 350, 10, P.sec),
  ] },
  { name: 'Luxury Dark', w: 350, h: 200, bg: (P) => P.dark, build: (P) => [
    shp(10, 10, 330, 180, 'transparent', { borderWidth: 1.5, borderColor: P.acc }), txt(B.company.toUpperCase(), 20, 28, 310, 16, { fontSize: 10, color: P.acc, align: 'center', fontWeight: '700' }),
    txt(B.name, 20, 56, 310, 36, { fontSize: 26, fontFamily: 'Serif', color: P.acc, align: 'center', fontWeight: '700' }), txt(B.role, 20, 96, 310, 18, { fontSize: 12, color: '#ffffff', align: 'center' }),
    shp(150, 124, 50, 1.5, P.acc), txt(B.phone + '   ' + B.email, 20, 138, 310, 16, { fontSize: 10, color: '#dddddd', align: 'center' }), txt(B.web, 20, 156, 310, 16, { fontSize: 10, color: '#dddddd', align: 'center' }),
  ] },
  { name: 'Portrait', w: 200, h: 350, bg: (P) => P.bg, build: (P) => [
    shp(0, 0, 200, 120, P.pri), img(60, 70, 80, 80, { radius: 40, borderWidth: 3, borderColor: '#ffffff' }),
    txt(B.name, 10, 162, 180, 28, { fontSize: 20, fontWeight: '700', color: P.pri, align: 'center' }), txt(B.role, 10, 192, 180, 18, { fontSize: 12, color: '#444444', align: 'center' }),
    shp(80, 220, 40, 2, P.sec), txt(info, 10, 232, 180, 66, { fontSize: 10, color: '#333333', align: 'center' }),
    shp(0, 310, 200, 40, P.pri), txt(B.company, 10, 322, 180, 18, { fontSize: 12, fontWeight: '700', color: '#ffffff', align: 'center' }),
  ] },
];
const cardPalettes = [
  { n: 'Navy', pri: '#10243E', sec: '#9CB4D4', bg: '#ffffff', dark: '#0B1B33', acc: '#C9A24B' }, { n: 'Teal', pri: '#0F766E', sec: '#99E0D6', bg: '#F0FDFA', dark: '#06302C', acc: '#E2C37E' },
  { n: 'Sunset', pri: '#EA580C', sec: '#FDBA74', bg: '#FFF7ED', dark: '#3A1A0A', acc: '#F4A261' }, { n: 'Graphite', pri: '#27272A', sec: '#A1A1AA', bg: '#ffffff', dark: '#18181B', acc: '#D4D4D8' },
];

function clampCardElement(element, width, height) {
  if (!element || typeof element !== 'object') return element;
  const next = { ...element };
  if (next.type === 'text') {
    next.w = Math.max(8, Math.min(width, next.w));
    next.h = Math.max(8, Math.min(height, next.h));
    next.x = Math.max(0, Math.min(width - next.w, next.x));
    next.y = Math.max(0, Math.min(height - next.h, next.y));
    next.autoFit = true;
    next.minimumFontScale = next.minimumFontScale || 0.72;
    next.lineHeight = next.lineHeight || Math.ceil(next.fontSize * 1.16);
  } else {
    next.w = Math.max(1, Math.min(width, next.w));
    next.h = Math.max(1, Math.min(height, next.h));
    next.x = Math.max(0, Math.min(width - next.w, next.x));
    next.y = Math.max(0, Math.min(height - next.h, next.y));
  }
  return next;
}

function polishCardElements(elements, width, height) {
  const usedIds = new Set();
  return elements.map((element) => {
    const polished = clampCardElement(element, width, height);
    if (!polished) return polished;
    if (!usedIds.has(polished.id)) {
      usedIds.add(polished.id);
      return polished;
    }
    return { ...polished, id: uid() };
  });
}

function cloneTextElement(element, text, x, y, w, h, options = {}) {
  return {
    ...(element || txt(text, x, y, w, h)),
    text,
    x,
    y,
    w,
    h,
    ...options,
  };
}

function makePortraitCardVariant(elements, width, height, primary, secondary) {
  const textElements = elements.filter((element) => element.type === 'text');
  const findText = (test, fallback) => textElements.find((element) => test(element.text || ''))?.text || fallback;
  const company = findText((text) => text === 'Company Name' || /company/i.test(text), B.company);
  const name = findText((text) => text === 'Your Name', B.name);
  const role = findText((text) => text === 'Designation', B.role);
  const contact = findText((text) => /@|www|phone|[+]/i.test(text) && text !== B.social, info);
  const social = findText((text) => text === B.social || /^@/.test(text), B.social);
  const sourceImage = elements.find((element) => element.type === 'image');
  const nextWidth = height;
  const nextHeight = width;

  const result = [
    shp(0, 0, nextWidth, 118, primary),
    sourceImage ? { ...sourceImage, x: 62, y: 68, w: 76, h: 76, radius: 38, borderWidth: 3, borderColor: '#ffffff' }
      : shp(62, 68, 76, 76, secondary, { radius: 38, borderWidth: 3, borderColor: '#ffffff' }),
    cloneTextElement(textElements.find((element) => element.text === name), name, 12, 158, 176, 34, { fontSize: 21, fontWeight: '700', color: primary, align: 'center' }),
    cloneTextElement(textElements.find((element) => element.text === role), role, 12, 194, 176, 22, { fontSize: 12, color: '#444444', align: 'center' }),
    shp(80, 224, 40, 2, secondary),
    cloneTextElement(textElements.find((element) => element.text === contact), contact, 12, 236, 176, 68, { fontSize: 10, color: '#333333', align: 'center' }),
    cloneTextElement(textElements.find((element) => element.text === social), social, 12, 308, 176, 18, { fontSize: 9, fontWeight: '700', color: primary, align: 'center' }),
    shp(0, 330, nextWidth, 20, primary),
    cloneTextElement(textElements.find((element) => element.text === company), company, 10, 334, 180, 14, { fontSize: 9, fontWeight: '700', color: '#ffffff', align: 'center' }),
  ];
  return polishCardElements(result, nextWidth, nextHeight);
}

function makeLandscapeCardVariant(elements, width, height, primary, secondary) {
  const textElements = elements.filter((element) => element.type === 'text');
  const findText = (test, fallback) => textElements.find((element) => test(element.text || ''))?.text || fallback;
  const company = findText((text) => text === 'Company Name' || /company/i.test(text), B.company);
  const name = findText((text) => text === 'Your Name', B.name);
  const role = findText((text) => text === 'Designation', B.role);
  const contact = findText((text) => /@|www|phone|[+]/i.test(text) && text !== B.social, info);
  const social = findText((text) => text === B.social || /^@/.test(text), B.social);
  const sourceImage = elements.find((element) => element.type === 'image');

  const nextWidth = width;
  const nextHeight = height;
  const result = [
    shp(0, 0, nextWidth, 56, primary),
    cloneTextElement(textElements.find((element) => element.text === company), company, 16, 14, 214, 28, { fontSize: 15, fontWeight: '700', color: '#ffffff' }),
    sourceImage ? { ...sourceImage, x: 274, y: 18, w: 58, h: 58, radius: 29, borderWidth: 3, borderColor: '#ffffff' }
      : shp(278, 18, 54, 54, secondary, { radius: 27, borderWidth: 2, borderColor: '#ffffff' }),
    cloneTextElement(textElements.find((element) => element.text === name), name, 16, 68, 242, 28, { fontSize: 18, fontWeight: '700', color: primary }),
    cloneTextElement(textElements.find((element) => element.text === role), role, 16, 98, 242, 18, { fontSize: 11, color: '#444444' }),
    cloneTextElement(textElements.find((element) => element.text === contact), contact, 16, 124, 318, 48, { fontSize: 9, color: '#333333' }),
    cloneTextElement(textElements.find((element) => element.text === social), social, 16, 176, 318, 14, { fontSize: 9, fontWeight: '700', color: primary }),
    shp(0, 190, nextWidth, 10, secondary),
  ];
  return polishCardElements(result, nextWidth, nextHeight);
}

function expandedCardElements(elements, width, height, palette, sourcePalette, layoutIndex) {
  const textElements = elements.filter((element) => element.type === 'text');
  const imageElement = elements.find((element) => element.type === 'image');
  const findText = (test, fallback) => textElements.find((element) => test(element.text || ''))?.text || fallback;
  const company = findText((text) => text === 'Company Name' || /company/i.test(text), B.company);
  const name = findText((text) => text === 'Your Name', B.name);
  const role = findText((text) => text === 'Designation', B.role);
  const contact = findText((text) => /@|www|phone|[+]/i.test(text) && text !== B.social, info);
  const social = findText((text) => text === B.social || /^@/.test(text), B.social);

  const portrait = height > width;
  const mode = layoutIndex % 5;
  let result;

  if (!portrait) {
    if (mode === 0) {
      result = [
        shp(0, 0, 112, height, palette.primary),
        imageElement ? { ...imageElement, x: 21, y: 28, w: 70, h: 70, radius: 35, borderWidth: 2, borderColor: '#ffffff' } : null,
        cloneTextElement(textElements.find((element) => element.text === company), company, 12, 112, 88, 54, { fontSize: 11, fontWeight: '700', color: '#ffffff', align: 'center' }),
        cloneTextElement(textElements.find((element) => element.text === name), name, 132, 24, 198, 30, { fontSize: 20, fontWeight: '700', color: palette.primary }),
        cloneTextElement(textElements.find((element) => element.text === role), role, 132, 56, 198, 20, { fontSize: 12, color: palette.text }),
        shp(132, 84, 44, 2, palette.secondary),
        cloneTextElement(textElements.find((element) => element.text === contact), contact, 132, 96, 198, 64, { fontSize: 10, color: palette.text }),
        cloneTextElement(textElements.find((element) => element.text === social), social, 132, 174, 198, 16, { fontSize: 9, fontWeight: '700', color: palette.primary }),
      ];
    } else if (mode === 1) {
      result = [
        shp(0, 0, width, 56, palette.primary),
        cloneTextElement(textElements.find((element) => element.text === company), company, 16, 14, 214, 28, { fontSize: 15, fontWeight: '700', color: '#ffffff' }),
        imageElement ? { ...imageElement, x: 274, y: 18, w: 58, h: 58, radius: 29, borderWidth: 3, borderColor: '#ffffff' } : shp(278, 18, 54, 54, palette.secondary, { radius: 27, borderWidth: 2, borderColor: '#ffffff' }),
        cloneTextElement(textElements.find((element) => element.text === name), name, 16, 68, 242, 28, { fontSize: 18, fontWeight: '700', color: palette.primary }),
        cloneTextElement(textElements.find((element) => element.text === role), role, 16, 98, 242, 18, { fontSize: 11, color: palette.text }),
        cloneTextElement(textElements.find((element) => element.text === contact), contact, 16, 124, 318, 58, { fontSize: 9, color: palette.text }),
        shp(0, 190, width, 10, palette.secondary),
      ];
    } else if (mode === 2) {
      result = [
        cloneTextElement(textElements.find((element) => element.text === company), company.toUpperCase(), 24, 18, 302, 18, { fontSize: 9, color: palette.primary, align: 'center', fontWeight: '700' }),
        cloneTextElement(textElements.find((element) => element.text === name), name, 24, 46, 302, 36, { fontSize: 24, fontFamily: 'Serif', fontWeight: '700', color: palette.text, align: 'center' }),
        cloneTextElement(textElements.find((element) => element.text === role), role, 24, 82, 302, 20, { fontSize: 12, color: palette.text, align: 'center' }),
        shp(155, 108, 40, 2, palette.primary),
        cloneTextElement(textElements.find((element) => element.text === contact), contact, 24, 122, 302, 24, { fontSize: 9, color: palette.text, align: 'center' }),
        cloneTextElement(textElements.find((element) => element.text === social), social, 24, 150, 302, 24, { fontSize: 9, color: palette.text, align: 'center' }),
      ];
    } else if (mode === 3) {
      result = [
        shp(width - 112, 0, 112, height, palette.primary),
        imageElement ? { ...imageElement, x: width - 91, y: 28, w: 70, h: 70, radius: 35, borderWidth: 2, borderColor: '#ffffff' } : null,
        cloneTextElement(textElements.find((element) => element.text === company), company, width - 100, 112, 88, 54, { fontSize: 11, fontWeight: '700', color: '#ffffff', align: 'center' }),
        cloneTextElement(textElements.find((element) => element.text === name), name, 20, 24, 198, 30, { fontSize: 20, fontWeight: '700', color: palette.primary, align: 'right' }),
        cloneTextElement(textElements.find((element) => element.text === role), role, 20, 56, 198, 20, { fontSize: 12, color: palette.text, align: 'right' }),
        shp(174, 84, 44, 2, palette.secondary),
        cloneTextElement(textElements.find((element) => element.text === contact), contact, 20, 96, 198, 64, { fontSize: 10, color: palette.text, align: 'right' }),
      ];
    } else {
      result = [
        shp(10, 10, width - 20, height - 20, 'transparent', { borderWidth: 1.5, borderColor: palette.primary }),
        cloneTextElement(textElements.find((element) => element.text === company), company.toUpperCase(), 20, 24, width - 40, 18, { fontSize: 9, color: palette.primary, align: 'center', fontWeight: '700' }),
        cloneTextElement(textElements.find((element) => element.text === name), name, 20, 50, width - 40, 36, { fontSize: 24, fontFamily: 'Serif', color: palette.primary, align: 'center', fontWeight: '700' }),
        cloneTextElement(textElements.find((element) => element.text === role), role, 20, 88, width - 40, 18, { fontSize: 12, color: palette.text, align: 'center' }),
        shp(width / 2 - 25, 112, 50, 1.5, palette.secondary),
        cloneTextElement(textElements.find((element) => element.text === contact), contact, 20, 124, width - 40, 44, { fontSize: 9, color: palette.text, align: 'center' }),
        cloneTextElement(textElements.find((element) => element.text === social), social, 20, 172, width - 40, 16, { fontSize: 9, fontWeight: '700', color: palette.primary, align: 'center' }),
      ];
    }
  } else if (mode === 0) {
    result = [
      shp(0, 0, width, 118, palette.primary),
      imageElement ? { ...imageElement, x: 62, y: 68, w: 76, h: 76, radius: 38, borderWidth: 3, borderColor: '#ffffff' } : null,
      cloneTextElement(textElements.find((element) => element.text === name), name, 12, 158, 176, 34, { fontSize: 21, fontWeight: '700', color: palette.primary, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === role), role, 12, 194, 176, 22, { fontSize: 12, color: palette.text, align: 'center' }),
      shp(80, 224, 40, 2, palette.secondary),
      cloneTextElement(textElements.find((element) => element.text === contact), contact, 12, 236, 176, 68, { fontSize: 10, color: palette.text, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === social), social, 12, 308, 176, 18, { fontSize: 9, fontWeight: '700', color: palette.primary, align: 'center' }),
      shp(0, 330, width, 20, palette.primary),
      cloneTextElement(textElements.find((element) => element.text === company), company, 10, 334, 180, 14, { fontSize: 9, fontWeight: '700', color: '#ffffff', align: 'center' }),
    ];
  } else if (mode === 1) {
    result = [
      shp(0, 0, width, 150, palette.primary),
      cloneTextElement(textElements.find((element) => element.text === company), company.toUpperCase(), 16, 18, 168, 18, { fontSize: 9, color: '#ffffff', align: 'center', fontWeight: '700' }),
      imageElement ? { ...imageElement, x: 60, y: 48, w: 80, h: 80, radius: 40, borderWidth: 3, borderColor: '#ffffff' } : null,
      cloneTextElement(textElements.find((element) => element.text === name), name, 12, 166, 176, 36, { fontSize: 21, fontWeight: '700', color: palette.primary, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === role), role, 12, 204, 176, 22, { fontSize: 12, color: palette.text, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === contact), contact, 12, 238, 176, 78, { fontSize: 10, color: palette.text, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === social), social, 12, 318, 176, 18, { fontSize: 9, color: palette.primary, align: 'center' }),
    ];
  } else if (mode === 2) {
    result = [
      cloneTextElement(textElements.find((element) => element.text === company), company.toUpperCase(), 10, 18, 180, 18, { fontSize: 9, color: palette.primary, align: 'center', fontWeight: '700' }),
      cloneTextElement(textElements.find((element) => element.text === name), name, 10, 58, 180, 40, { fontSize: 23, fontFamily: 'Serif', fontWeight: '700', color: palette.text, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === role), role, 10, 100, 180, 20, { fontSize: 12, color: palette.text, align: 'center' }),
      shp(80, 130, 40, 2, palette.primary),
      cloneTextElement(textElements.find((element) => element.text === contact), contact, 10, 148, 180, 112, { fontSize: 10, color: palette.text, align: 'center' }),
      shp(0, 330, width, 20, palette.primary),
    ];
  } else if (mode === 3) {
    result = [
      shp(0, 0, 64, height, palette.primary),
      imageElement ? { ...imageElement, x: 8, y: 24, w: 48, h: 48, radius: 24, borderWidth: 2, borderColor: '#ffffff' } : null,
      cloneTextElement(textElements.find((element) => element.text === company), company, 8, 86, 48, 70, { fontSize: 9, fontWeight: '700', color: '#ffffff', align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === name), name, 82, 58, 106, 46, { fontSize: 18, fontWeight: '700', color: palette.primary, align: 'right' }),
      cloneTextElement(textElements.find((element) => element.text === role), role, 82, 106, 106, 22, { fontSize: 11, color: palette.text, align: 'right' }),
      shp(148, 136, 40, 2, palette.secondary),
      cloneTextElement(textElements.find((element) => element.text === contact), contact, 82, 148, 106, 120, { fontSize: 9, color: palette.text, align: 'right' }),
    ];
  } else {
    result = [
      shp(10, 10, width - 20, height - 20, 'transparent', { borderWidth: 1.5, borderColor: palette.primary }),
      cloneTextElement(textElements.find((element) => element.text === company), company.toUpperCase(), 20, 28, width - 40, 18, { fontSize: 9, color: palette.primary, align: 'center', fontWeight: '700' }),
      cloneTextElement(textElements.find((element) => element.text === name), name, 20, 78, width - 40, 42, { fontSize: 23, fontFamily: 'Serif', color: palette.primary, align: 'center', fontWeight: '700' }),
      cloneTextElement(textElements.find((element) => element.text === role), role, 20, 122, width - 40, 22, { fontSize: 12, color: palette.text, align: 'center' }),
      shp(width / 2 - 25, 154, 50, 1.5, palette.secondary),
      cloneTextElement(textElements.find((element) => element.text === contact), contact, 20, 168, width - 40, 96, { fontSize: 10, color: palette.text, align: 'center' }),
      cloneTextElement(textElements.find((element) => element.text === social), social, 20, 276, width - 40, 18, { fontSize: 9, color: palette.primary, align: 'center', fontWeight: '700' }),
    ];
  }

  const accentWidth = 2;
  const accentHeight = 2;
  const accentX = layoutIndex % Math.max(1, width - accentWidth);
  const accentY = Math.floor(layoutIndex / Math.max(1, width - accentWidth)) % Math.max(1, height - accentHeight);
  result.push(shp(accentX, accentY, accentWidth, accentHeight, palette.secondary, {
    radius: 1,
    opacity: 0.95,
  }));

  return polishCardElements(result.filter(Boolean), width, height);
}

const CARD_DESIGN_NAMES = [
  'Signature Split', 'Executive Header', 'Quiet Monogram', 'Gallery Rail',
  'Noir Frame', 'Studio Portrait', 'Modern Footer', 'Editorial Grid',
  'Brand Panel', 'Precision Stack', 'Color Block', 'Artisan Mark',
  'Minimal Profile', 'Geometric Crest', 'Classic Column',
];

function cardPaletteValues(palette, designIndex) {
  const mode = designIndex % CARD_DESIGN_NAMES.length;
  const dark = mode === 4 || mode === 11;
  return {
    primary: palette.primary || palette.pri || '#173F5F',
    secondary: palette.secondary || palette.sec || '#A8C7D8',
    background: dark ? (palette.dark || '#142437') : (palette.background || palette.bg || '#FFFFFF'),
    dark,
    ink: dark ? '#F8FAFC' : (palette.text || '#25323A'),
    muted: dark ? '#D1D9E2' : '#586775',
    accent: palette.acc || palette.secondary || palette.sec || '#A8C7D8',
  };
}

function businessCardBackground(palette, designIndex) {
  return cardPaletteValues(palette, designIndex).background;
}

const businessCardContactIcons = {
  phone: String.fromCodePoint(0xEADA),
  email: String.fromCodePoint(0xED35),
  website: String.fromCodePoint(0xEC51),
  location: String.fromCodePoint(0xECC6),
  social: String.fromCodePoint(0xECFA),
};

function buildRedesignedBusinessCard(width, height, luxury = false) {
  const navy = luxury ? '#0B1930' : '#12243A';
  const panel = luxury ? '#101F38' : '#20344C';
  const accent = luxury ? '#D8BC78' : '#AFC4D8';
  const text = luxury ? '#F5F0E4' : '#F6F8FB';
  const muted = luxury ? '#C7C2B8' : '#C7D1DC';
  const elements = [];
  const companyLogo = luxury
    ? img(22, 16, 22, 22, { radius: 4, borderWidth: 1, borderColor: accent })
    : img(15, 10, 22, 22, { radius: 4, borderWidth: 1, borderColor: accent });
  const company = luxury
    ? txt(B.company, 51, 15, 116, 24, {
      fontSize: 8.5, fontWeight: '700', color: accent, letterSpacing: 0.7,
      lineHeight: 10, align: 'left', autoFit: true, minimumFontScale: 0.72, maxLines: 2,
    })
    : txt(B.company, 47, 10, 288, 22, {
      fontSize: 10, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.8,
      lineHeight: 12, autoFit: true, minimumFontScale: 0.72, maxLines: 2,
    });

  elements.push(
    shp(0, 0, width, height, navy),
    ...(luxury
      ? [
        shp(180, 0, width - 180, height, panel),
        shp(12, 12, width - 24, height - 24, 'transparent', {
          borderWidth: 1.5, borderColor: accent, radius: 8,
        }),
      ]
      : [
        shp(0, 0, width, 42, '#0C1A2C'),
        shp(0, 42, 122, height - 42, panel),
      ]),
    companyLogo,
    company,
  );

  if (luxury) {
    elements.push(
      txt('CONTACT', 198, 18, 132, 13, {
        fontSize: 7, fontWeight: '700', color: accent, letterSpacing: 1.2,
        lineHeight: 9, autoFit: true, minimumFontScale: 0.8, maxLines: 1,
      }),
      img(22, 141, 44, 44, { radius: 22, borderWidth: 1.5, borderColor: accent }),
      txt(B.name, 22, 54, 142, 49, {
        fontSize: 22, fontWeight: '700', fontFamily: 'Serif', color: text,
        lineHeight: 25, autoFit: true, minimumFontScale: 0.72, maxLines: 2,
      }),
      txt(B.role, 22, 106, 142, 30, {
        fontSize: 8.5, color: muted, lineHeight: 9.5,
        autoFit: true, minimumFontScale: 0.72, maxLines: 3,
      }),
    );
  } else {
    elements.push(
      img(28, 55, 66, 66, { radius: 33, borderWidth: 2, borderColor: accent }),
      txt(B.name, 12, 129, 98, 34, {
        fontSize: 14, fontWeight: '700', color: text,
        lineHeight: 16, autoFit: true, minimumFontScale: 0.7, maxLines: 2,
      }),
      txt(B.role, 12, 165, 98, 30, {
        fontSize: 8, color: muted, lineHeight: 9,
        autoFit: true, minimumFontScale: 0.72, maxLines: 3,
      }),
    );
  }

  const contacts = [
    [businessCardContactIcons.phone, B.phone, 'phone'],
    [businessCardContactIcons.email, B.email, 'email'],
    [businessCardContactIcons.website, B.web, 'website'],
    [businessCardContactIcons.location, B.addr, 'location'],
    [businessCardContactIcons.social, B.social, 'social'],
  ];
  const contactX = luxury ? 198 : 144;
  const textX = luxury ? 218 : 164;
  const rowY = luxury ? 37 : 57;
  const rowStep = luxury ? 28 : 23;
  const rowHeight = luxury ? 25 : 20;
  const iconColor = accent;

  contacts.forEach(([glyph, value, key], index) => {
    const y = rowY + index * rowStep;
    const groupId = `business-card-contact-${key}`;
    elements.push(
      txt(glyph, contactX, y + (rowHeight - 13) / 2, 13, 13, {
        fontSize: 11, color: iconColor, fontFamily: 'Ionicons',
        align: 'center', lineHeight: 13, autoFit: true, minimumFontScale: 0.9, maxLines: 1,
        groupId, groupRole: 'contact-icon',
      }),
      txt(value, textX, y, width - textX - (luxury ? 25 : 14), rowHeight, {
        fontSize: luxury ? 8 : 8.5, color: key === 'social' ? accent : muted,
        fontWeight: key === 'social' ? '700' : '400',
        lineHeight: luxury ? 8.5 : 9.5, align: 'left',
        autoFit: true, minimumFontScale: 0.7, maxLines: luxury ? 3 : 2,
        groupId, groupRole: 'contact-value',
      }),
    );
  });

  return polishCardElements(elements, width, height);
}

function buildBusinessCardComposition(elements, width, height, palette, designIndex) {
  const colors = cardPaletteValues(palette, designIndex);
  const portrait = height > width;
  const mode = designIndex % CARD_DESIGN_NAMES.length;
  const variation = Math.floor(designIndex / CARD_DESIGN_NAMES.length);
  const step = variation % 10;
  const align = variation % 2 ? 'right' : 'left';
  const imageShape = variation % 3 === 0 ? 'circle' : variation % 3 === 1 ? 'rounded' : 'square';
  const sourceImage = elements.find((element) => element.type === 'image');
  const result = [];
  const px = (value) => Math.round(value * width);
  const py = (value) => Math.round(value * height);
  const shape = (x, y, w, h, color, options = {}) => {
    result.push(shp(px(x), py(y), px(w), py(h), color, options));
  };
  const image = (x, y, w, h, radius = imageShape) => {
    const factor = 0.86 + step * 0.018;
    const imageW = w * factor;
    const imageH = h * factor;
    const imageX = x + (w - imageW) / 2;
    const imageY = y + (h - imageH) / 2;
    const corner = radius === 'circle' ? Math.min(px(imageW), py(imageH)) / 2
      : radius === 'square' ? 0 : 9;
    result.push(sourceImage
      ? {
        ...sourceImage,
        x: px(imageX),
        y: py(imageY),
        w: px(imageW),
        h: py(imageH),
        radius: corner,
        borderWidth: 2,
        borderColor: colors.background,
      }
      : img(px(imageX), py(imageY), px(imageW), py(imageH), {
        radius: corner,
        borderWidth: 2,
        borderColor: colors.background,
      }));
  };
  const text = (value, x, y, w, h, fontSize, options = {}) => {
    result.push(txt(value, px(x), py(y), px(w), py(h), {
      fontSize,
      lineHeight: options.lineHeight || Math.ceil(fontSize * 1.16),
      color: colors.ink,
      ...options,
    }));
  };
  const company = (x, y, w, h, color = colors.primary, textAlign = 'left') => {
    const boxWidth = w * width;
    const fontSize = boxWidth < 130 ? 6.5 : boxWidth < 180 ? 7.5 : 9;
    const lineHeight = boxWidth < 130 ? 8 : boxWidth < 180 ? 9 : 10;
    text(B.company, x, y, w, h, fontSize, {
      fontWeight: '700',
      color,
      align: textAlign,
      letterSpacing: 0.6,
      lineHeight,
      minimumFontScale: 0.7,
      maxLines: Math.max(1, Math.floor(py(h) / lineHeight)),
    });
  };
  const identity = (x, y, w, textAlign = 'left', serif = false) => {
    const boxWidth = w * width;
    const nameSize = boxWidth < 130 ? 12 : boxWidth < 210 ? 16 : (serif ? 22 : 19);
    const roleSize = boxWidth < 130 ? 9 : 11;
    const nameHeight = portrait ? 0.15 : 0.24;
    const roleHeight = portrait ? 0.08 : 0.14;
    text(B.name, x, y, w, nameHeight, nameSize, {
      fontWeight: '700',
      fontFamily: serif ? 'Serif' : 'System',
      align: textAlign,
      lineHeight: nameSize + 2,
      maxLines: 2,
    });
    text(B.role, x, y + nameHeight + (portrait ? 0.008 : 0.012), w, roleHeight, roleSize, {
      color: colors.muted,
      align: textAlign,
      lineHeight: roleSize + 1,
      maxLines: 2,
    });
  };
  const contacts = (x, y, w, h, textAlign = 'left', labeled = false, compact = null) => {
    const rows = [B.phone, B.email, B.web, B.addr];
    const rowGap = compact ? 0 : 1;
    const fontSize = compact || (w * width < 160 ? 7.5 : 8.5);
    const lineHeight = fontSize;
    const rowHeight = (py(h) - rowGap * (rows.length - 1)) / rows.length;
    rows.forEach((value, index) => {
      const label = labeled ? ['TEL  ', 'MAIL  ', 'WEB  ', 'CITY  '][index] : '';
      text(label + value, x, y + (rowHeight + rowGap) * index / height, w, rowHeight / height, fontSize, {
        color: colors.muted,
        align: textAlign,
        lineHeight,
        minimumFontScale: 0.7,
        maxLines: Math.max(1, Math.floor(rowHeight / lineHeight)),
      });
    });
  };
  const social = (x, y, w, h, textAlign = 'left', color = colors.dark ? colors.accent : colors.primary) => {
    text(B.social, x, y, w, h, 8, {
      fontWeight: '700',
      color,
      align: textAlign,
      lineHeight: 8,
      maxLines: Math.max(1, Math.floor(py(h) / 8)),
    });
  };
  if (!portrait) {
    switch (mode) {
      case 0:
        shape(0, 0, 0.29 + step * 0.012, 1, colors.primary);
        image(0.055, 0.1, 0.18, 0.34);
        company(0.035, 0.56, 0.22, 0.3, '#FFFFFF', 'center');
        identity(0.36, 0.1, 0.58, align);
        contacts(0.36, 0.51, 0.58, 0.24, align);
        social(0.36, 0.83, 0.58, 0.08, align);
        break;
      case 1:
        shape(0, 0, 1, 0.28 + step * 0.012, colors.primary);
        company(0.055, 0.06, 0.66, 0.1, '#FFFFFF');
        identity(0.055, 0.34, 0.64);
        image(0.77, 0.07, 0.17, 0.37);
        contacts(0.055, 0.74, 0.88, 0.19);
        social(0.055, 0.94, 0.88, 0.04, 'center');
        break;
      case 2:
        image(0.425, 0.035, 0.15, 0.24);
        company(0.12, 0.29, 0.76, 0.06, colors.primary, 'center');
        identity(0.08, 0.36, 0.84, 'center', true);
        contacts(0.08, 0.76, 0.84, 0.19, 'center');
        social(0.08, 0.96, 0.84, 0.03, 'center');
        break;
      case 3:
        shape(0.72 - step * 0.01, 0, 0.28 + step * 0.01, 1, colors.primary);
        image(0.77, 0.1, 0.18, 0.34);
        company(0.75, 0.48, 0.23, 0.32, '#FFFFFF', 'center');
        identity(0.055, 0.1, 0.58, 'center');
        contacts(0.055, 0.51, 0.58, 0.39, 'center');
        social(0.055, 0.92, 0.58, 0.06, 'center');
        break;
      case 4:
        shape(0.035, 0.06, 0.93, 0.88, 'transparent', { borderWidth: 1.5, borderColor: colors.accent, radius: 5 });
        company(0.14, 0.07, 0.72, 0.06, colors.accent, 'center');
        image(0.445, 0.14, 0.11, 0.18, 'circle');
        identity(0.11, 0.31, 0.78, 'center', true);
        if (designIndex === 4 && palette.pri === '#10243E') {
          contacts(0.11, 0.755, 0.78, 0.15, 'center', false, 7.5);
          social(0.11, 0.91, 0.78, 0.04, 'center');
        } else {
          contacts(0.11, 0.76, 0.78, 0.18, 'center');
          social(0.11, 0.95, 0.78, 0.04, 'center');
        }
        break;
      case 5:
        image(0.035, 0.12, 0.29, 0.7);
        shape(0.36, 0.12, 0.008, 0.7, colors.secondary);
        company(0.41, 0.13, 0.53, 0.09);
        identity(0.39, 0.25, 0.57);
        contacts(0.39, 0.66, 0.57, 0.24);
        social(0.39, 0.92, 0.57, 0.06);
        break;
      case 6:
        shape(0, 0.76, 1, 0.24, colors.primary);
        company(0.055, 0.83, 0.58, 0.09, '#FFFFFF');
        identity(0.055, 0.1, 0.62, 'left', step % 2 === 1);
        image(0.76, 0.11, 0.18, 0.38, 'circle');
        contacts(0.055, 0.51, 0.62, 0.22);
        social(0.68, 0.84, 0.26, 0.08, 'right', '#FFFFFF');
        break;
      case 7:
        shape(0, 0, 0.055, 1, colors.primary);
        shape(0.055, 0, 0.945, 0.12, colors.secondary);
        image(0.08, 0.22, 0.19, 0.42, 'rounded');
        company(0.34, 0.19, 0.58, 0.09);
        identity(0.34, 0.29, 0.58, 'left', true);
        contacts(0.34, 0.7, 0.58, 0.19);
        social(0.34, 0.91, 0.58, 0.06);
        break;
      case 8:
        shape(0.69, 0, 0.31, 1, colors.primary);
        company(0.06, 0.13, 0.54, 0.08);
        identity(0.06, 0.24, 0.54, 'left', true);
        contacts(0.06, 0.65, 0.54, 0.25);
        image(0.75, 0.17, 0.2, 0.4, 'rounded');
        social(0.72, 0.72, 0.25, 0.08, 'center');
        break;
      case 9:
        company(0.06, 0.1, 0.45, 0.08);
        image(0.78, 0.07, 0.16, 0.31, 'circle');
        identity(0.06, 0.2, 0.64, 'left', true);
        contacts(0.1, 0.61, 0.52, 0.36);
        social(0.69, 0.78, 0.25, 0.09, 'right');
        break;
      case 10:
        shape(0, 0, 1, 0.18, colors.primary);
        image(0.07, 0.05, 0.17, 0.28, 'circle');
        company(0.29, 0.06, 0.62, 0.09, '#FFFFFF', 'right');
        identity(0.08, 0.34, 0.84, 'center');
        contacts(0.08, 0.75, 0.84, 0.19, 'center', true);
        social(0.08, 0.95, 0.84, 0.04, 'center');
        break;
      case 11:
        shape(0.04, 0.08, 0.92, 0.84, 'transparent', { borderWidth: 1.3, borderColor: colors.primary, radius: 8 });
        shape(0.04, 0.08, 0.29, 0.84, colors.primary);
        image(0.09, 0.25, 0.18, 0.35, 'circle');
        company(0.07, 0.62, 0.23, 0.29, '#FFFFFF', 'center');
        identity(0.39, 0.15, 0.5, 'left', true);
        contacts(0.39, 0.55, 0.5, 0.36);
        social(0.39, 0.93, 0.5, 0.05, 'center');
        break;
      case 12:
        shape(0, 0, 0.12, 1, colors.primary);
        image(0.025, 0.1, 0.07, 0.19, 'circle');
        company(0.16, 0.1, 0.76, 0.08);
        identity(0.16, 0.22, 0.76, 'left', true);
        contacts(0.16, 0.63, 0.76, 0.27);
        social(0.16, 0.92, 0.76, 0.06);
        break;
      case 13:
        shape(0, 0, 0.34, 1, colors.primary);
        shape(0.34, 0.08, 0.01, 0.84, colors.secondary);
        image(0.075, 0.19, 0.2, 0.42, imageShape);
        company(0.06, 0.65, 0.23, 0.3, '#FFFFFF', 'center');
        identity(0.4, 0.11, 0.54, 'center');
        contacts(0.4, 0.52, 0.54, 0.3);
        social(0.4, 0.85, 0.54, 0.08);
        break;
      default:
        shape(0, 0, 1, 0.27, colors.primary);
        shape(0.67, 0.27, 0.33, 0.73, colors.secondary);
        image(0.73, 0.4, 0.2, 0.38, 'circle');
        company(0.06, 0.07, 0.58, 0.09, '#FFFFFF');
        identity(0.06, 0.32, 0.55, 'left', true);
        contacts(0.06, 0.73, 0.55, 0.19);
        social(0.7, 0.94, 0.27, 0.05, 'center');
        break;
    }
  } else {
    switch (mode) {
      case 0:
        shape(0, 0, 1, 0.24, colors.primary);
        image(0.39, 0.08, 0.22, 0.12, 'circle');
        company(0.08, 0.28, 0.84, 0.045, colors.primary, 'center');
        identity(0.08, 0.36, 0.84, 'center');
        contacts(0.09, 0.61, 0.82, 0.25, 'center');
        social(0.08, 0.88, 0.84, 0.06, 'center');
        break;
      case 1:
        shape(0, 0, 0.3, 1, colors.primary);
        image(0.045, 0.14, 0.21, 0.12, 'circle');
        company(0.035, 0.3, 0.23, 0.18, '#FFFFFF', 'center');
        identity(0.37, 0.13, 0.57, 'center');
        contacts(0.37, 0.4, 0.57, 0.34, 'center');
        social(0.37, 0.79, 0.57, 0.07, 'center');
        break;
      case 2:
        image(0.38, 0.04, 0.24, 0.12, imageShape);
        company(0.1, 0.19, 0.8, 0.05, colors.primary, 'center');
        identity(0.08, 0.28, 0.84, 'center', true);
        contacts(0.12, 0.53, 0.76, 0.27, 'center');
        social(0.08, 0.84, 0.84, 0.06, 'center');
        break;
      case 3:
        shape(0.72, 0, 0.28, 1, colors.primary);
        image(0.755, 0.13, 0.21, 0.12, 'circle');
        company(0.735, 0.3, 0.25, 0.18, '#FFFFFF', 'center');
        identity(0.055, 0.1, 0.59, 'center');
        contacts(0.055, 0.4, 0.59, 0.34, 'center');
        social(0.055, 0.79, 0.59, 0.07, 'center');
        break;
      case 4:
        shape(0.06, 0.035, 0.88, 0.93, 'transparent', { borderWidth: 1.5, borderColor: colors.accent, radius: 5 });
        company(0.12, 0.08, 0.76, 0.05, colors.accent, 'center');
        image(0.41, 0.17, 0.18, 0.1, 'circle');
        identity(0.1, 0.28, 0.8, 'center', true);
        contacts(0.12, 0.53, 0.76, 0.27, 'center');
        social(0.1, 0.85, 0.8, 0.06, 'center', colors.accent);
        break;
      case 5:
        shape(0, 0, 1, 0.28, colors.primary);
        image(0.36, 0.12, 0.28, 0.16, 'circle');
        company(0.08, 0.32, 0.84, 0.05, colors.primary, 'center');
        identity(0.08, 0.41, 0.84, 'center');
        contacts(0.08, 0.66, 0.84, 0.22, 'center');
        social(0.08, 0.9, 0.84, 0.05, 'center');
        break;
      case 6:
        shape(0, 0.77, 1, 0.23, colors.primary);
        image(0.4, 0.08, 0.2, 0.12, 'circle');
        company(0.08, 0.25, 0.84, 0.05, colors.primary, 'center');
        identity(0.08, 0.34, 0.84, 'center');
        contacts(0.1, 0.59, 0.8, 0.22, 'center');
        social(0.08, 0.84, 0.84, 0.06, 'center', '#FFFFFF');
        break;
      case 7:
        shape(0, 0, 0.075, 1, colors.primary);
        shape(0.075, 0, 0.925, 0.16, colors.secondary);
        image(0.39, 0.22, 0.22, 0.12, 'rounded');
        company(0.12, 0.38, 0.76, 0.05, colors.primary, 'center');
        identity(0.1, 0.47, 0.8, 'center', true);
        contacts(0.12, 0.72, 0.76, 0.23, 'center');
        social(0.12, 0.96, 0.76, 0.03, 'center');
        break;
      case 8:
        shape(0.67, 0, 0.33, 1, colors.primary);
        image(0.74, 0.12, 0.2, 0.12, imageShape);
        company(0.71, 0.29, 0.25, 0.18, '#FFFFFF', 'center');
        identity(0.07, 0.12, 0.54, 'left', true);
        contacts(0.07, 0.38, 0.54, 0.34);
        social(0.07, 0.77, 0.54, 0.07);
        break;
      case 9:
        company(0.08, 0.08, 0.84, 0.05, colors.primary, 'center');
        image(0.39, 0.17, 0.22, 0.12, 'circle');
        identity(0.08, 0.32, 0.84, 'center', true);
        contacts(0.12, 0.56, 0.76, 0.31, 'center', true);
        social(0.08, 0.9, 0.84, 0.06, 'center');
        break;
      case 10:
        shape(0, 0, 0.35, 1, colors.primary);
        image(0.075, 0.21, 0.2, 0.12, 'circle');
        company(0.055, 0.38, 0.24, 0.18, '#FFFFFF', 'center');
        identity(0.41, 0.14, 0.53, 'left');
        contacts(0.41, 0.41, 0.53, 0.33);
        social(0.41, 0.79, 0.53, 0.07);
        break;
      case 11:
        shape(0.045, 0.04, 0.91, 0.92, 'transparent', { borderWidth: 1.25, borderColor: colors.primary, radius: 8 });
        shape(0.045, 0.04, 0.91, 0.2, colors.primary);
        company(0.1, 0.09, 0.8, 0.06, '#FFFFFF', 'center');
        image(0.41, 0.27, 0.18, 0.1, 'circle');
        identity(0.1, 0.41, 0.8, 'center', true);
        contacts(0.13, 0.66, 0.74, 0.22, 'center');
        social(0.1, 0.9, 0.8, 0.05, 'center');
        break;
      case 12:
        shape(0.86, 0, 0.14, 1, colors.secondary);
        image(0.72, 0.09, 0.2, 0.12, 'circle');
        company(0.07, 0.1, 0.55, 0.05);
        identity(0.07, 0.22, 0.55, 'left', true);
        contacts(0.07, 0.49, 0.55, 0.32);
        social(0.07, 0.85, 0.55, 0.06);
        break;
      case 13:
        shape(0, 0, 1, 0.2, colors.primary);
        image(0.08, 0.08, 0.2, 0.12, 'square');
        company(0.34, 0.09, 0.58, 0.05, '#FFFFFF', 'right');
        identity(0.08, 0.28, 0.84, 'left', true);
        contacts(0.08, 0.52, 0.84, 0.28);
        social(0.08, 0.83, 0.84, 0.06);
        break;
      default:
        shape(0, 0.72, 1, 0.28, colors.primary);
        image(0.4, 0.04, 0.2, 0.12, 'circle');
        company(0.12, 0.2, 0.76, 0.07, colors.primary, 'center');
        identity(0.08, 0.31, 0.84, 'center', true);
        contacts(0.1, 0.56, 0.8, 0.25, 'center');
        social(0.08, 0.82, 0.84, 0.06, 'center', '#FFFFFF');
        break;
    }
  }

  const motifStart = result.length;
  const motif = variation % 10;
  if (motif === 0) shape(0, 0, 0.22, 0.16, colors.secondary, { opacity: 0.28 });
  else if (motif === 1) shape(0.78, 0, 0.22, 0.16, colors.secondary, { opacity: 0.28 });
  else if (motif === 2) shape(0, 0, 1, 0.1, colors.secondary, { opacity: 0.22 });
  else if (motif === 3) shape(0, 0.9, 1, 0.1, colors.secondary, { opacity: 0.22 });
  else if (motif === 4) shape(0, 0, 0.055, 1, colors.secondary, { opacity: 0.28 });
  else if (motif === 5) shape(0.945, 0, 0.055, 1, colors.secondary, { opacity: 0.28 });
  else if (motif === 6) shape(0, 0.78, 0.22, 0.22, colors.secondary, { opacity: 0.28 });
  else if (motif === 7) shape(0.78, 0.78, 0.22, 0.22, colors.secondary, { opacity: 0.28 });
  else if (motif === 8) shape(0.78, 0, 0.22, 0.22, colors.secondary, { opacity: 0.28 });
  else shape(0.04, 0.06, 0.92, 0.88, 'transparent', {
    borderWidth: 1.5,
    borderColor: colors.accent,
    radius: 5,
  });
  const contentIndex = result.findIndex((element) => element.type === 'text' || element.type === 'image');
  const [variantMotif] = result.splice(motifStart);
  result.splice(contentIndex < 0 ? result.length : contentIndex, 0, variantMotif);
  return polishCardElements(result, width, height);
}

/* ========================= INVITATIONS ========================= */
const occasions = [
  { n: 'Birthday Bash', head: 'A Sweet Celebration', e: '🎂', a: '#DB2777', bg: '#FFF1F7', msg: 'Join us to celebrate a very special birthday with cake, music and fun.' },
  { n: 'Wedding', head: 'Together Forever', e: '💍', a: '#9A6B2F', bg: '#FFFBF2', msg: 'Together with their families, request the honour of your presence at their wedding.' },
  { n: 'Nikkah', head: 'A Sacred Promise', e: '💍', a: '#0F766E', bg: '#F0FDFA', msg: 'With the blessings of Allah, we invite you to witness the Nikkah.' },
  { n: 'Walima', head: 'A Joyful Walima', e: '🌙', a: '#7C3AED', bg: '#F5F3FF', msg: 'Please join us for the Walima dinner and share our happiness.' },
  { n: 'Eid Mubarak', head: 'A Joyful Eid', e: '🌙', a: '#16A34A', bg: '#F0FDF4', msg: 'Wishing you and your family joy, peace and blessings this Eid.' },
  { n: 'Anniversary', head: 'Still Choosing Us', e: '❤️', a: '#BE123C', bg: '#FFF1F2', msg: 'Celebrating years of love, laughter and togetherness.' },
  { n: 'Engagement', head: 'The Next Chapter', e: '💎', a: '#2563EB', bg: '#EFF6FF', msg: 'Join us for an evening to celebrate our engagement.' },
  { n: 'Baby Shower', head: 'Our Little Miracle', e: '🍼', a: '#0EA5E9', bg: '#F0F9FF', msg: 'A little one is on the way! Come shower the parents-to-be with love.' },
  { n: 'Graduation', head: 'Graduation Party', e: '🎓', a: '#1E3A8A', bg: '#F8FAFC', msg: 'We did it! Celebrate this milestone with us.' },
  { n: 'Party Night', head: "Let's Party!", e: '🎉', a: '#F59E0B', bg: '#FFFBEB', msg: 'Great food, great music, great company. Do not miss it!' },
  { n: 'Congratulations', head: 'Congratulations!', e: '🏆', a: '#CA8A04', bg: '#FEFCE8', msg: 'Wishing you every success. So proud of what you have achieved.' },
  { n: 'Thank You', head: 'Thank You', e: '🙏', a: '#0D9488', bg: '#F0FDFA', msg: 'Your kindness and support mean the world to us.' },
  { n: 'Housewarming', head: 'Housewarming', e: '🏠', a: '#B45309', bg: '#FFF7ED', msg: 'Come see our new home and celebrate with us.' },
  { n: 'Get Well Soon', head: 'Get Well Soon', e: '🌻', a: '#EAB308', bg: '#FEFCE8', msg: 'Sending warm wishes and prayers for a speedy recovery.' },
  { n: 'New Year', head: 'Happy New Year', e: '🎆', a: '#C9A24B', bg: '#0F172A', dark: true, msg: 'Cheers to new beginnings and a wonderful year ahead.' },
  { n: 'Ramadan Kareem', head: 'Ramadan Kareem', e: '☪️', a: '#E2C37E', bg: '#052E2B', dark: true, msg: 'May this blessed month bring you peace, mercy and forgiveness.' },
  { n: 'Mehndi Night', head: 'Mehndi Night', e: '🌿', a: '#16A34A', bg: '#FEFCE8', msg: 'Music, colours and henna — join us for the Mehndi celebration.' },
  { n: 'Farewell', head: 'Farewell Party', e: '👋', a: '#6366F1', bg: '#EEF2FF', msg: 'Join us to wish a colleague and friend the very best.' },
  { n: 'Welcome', head: 'Welcome!', e: '🤝', a: '#0891B2', bg: '#ECFEFF', msg: 'We are so happy to have you with us.' },
  { n: 'Aqiqah', head: 'Aqiqah Invitation', e: '🌸', a: '#DB2777', bg: '#FDF2F8', msg: 'Join us in celebrating the blessing of our newborn.' },
];
const det = 'Saturday, 12 December 2026\n7:00 PM onwards\nVenue Name, City';
const rsvp = 'RSVP: +92 300 0000000';
const inviteLayouts = [
  { w: 360, h: 500, name: 'Framed', build: (O, tc, mc) => [
    shp(14, 14, 332, 472, 'transparent', { borderWidth: 2, borderColor: O.a }), txt(O.e, 20, 36, 320, 50, { fontSize: 38, align: 'center' }),
    txt(O.head, 30, 96, 300, 44, { fontSize: 29, fontFamily: 'Serif', fontWeight: '700', color: O.a, align: 'center' }), txt(O.msg, 40, 150, 280, 54, { fontSize: 13, color: mc, align: 'center' }),
    txt('Host Name', 30, 218, 300, 30, { fontSize: 22, fontFamily: 'Script', color: tc, align: 'center' }), shp(160, 266, 40, 2, O.a),
    txt(det, 30, 284, 300, 76, { fontSize: 14, color: tc, align: 'center', fontWeight: '600' }), txt(rsvp, 30, 420, 300, 20, { fontSize: 12, color: mc, align: 'center' }),
  ] },
  { w: 400, h: 400, name: 'Bold Square', build: (O, tc, mc) => [
    shp(-60, -60, 220, 220, '#ffffff', { opacity: 0.15, radius: 110 }), shp(280, 270, 200, 200, '#ffffff', { opacity: 0.15, radius: 100 }),
    txt(O.e, 20, 24, 360, 50, { fontSize: 38, align: 'center' }), txt(O.head, 20, 78, 360, 48, { fontSize: 32, fontWeight: '800', color: '#ffffff', align: 'center' }),
    txt(O.msg, 50, 134, 300, 50, { fontSize: 13, color: '#ffffff', align: 'center' }), txt('Host Name', 20, 200, 360, 30, { fontSize: 22, fontFamily: 'Script', color: '#ffffff', align: 'center' }),
    shp(70, 248, 260, 100, '#ffffff', { radius: 16, opacity: 0.95 }), txt(det, 80, 258, 240, 76, { fontSize: 13, color: O.a, align: 'center', fontWeight: '700' }), txt(rsvp, 20, 362, 360, 18, { fontSize: 11, color: '#ffffff', align: 'center' }),
  ], solid: true },
  { w: 500, h: 350, name: 'Landscape Split', build: (O, tc, mc) => [
    shp(0, 0, 190, 350, O.a), txt(O.e, 10, 60, 170, 60, { fontSize: 48, align: 'center' }), txt(O.head, 14, 130, 162, 90, { fontSize: 24, fontWeight: '800', color: '#ffffff', align: 'center' }),
    txt(O.msg, 215, 34, 260, 66, { fontSize: 13, color: mc }), txt('Host Name', 215, 116, 260, 30, { fontSize: 22, fontFamily: 'Script', color: tc }), shp(215, 156, 50, 2, O.a),
    txt(det, 215, 172, 260, 76, { fontSize: 14, color: tc, fontWeight: '600' }), txt(rsvp, 215, 300, 260, 20, { fontSize: 12, color: mc }),
  ] },
  { w: 360, h: 640, name: 'Story', build: (O, tc, mc) => [
    shp(0, 0, 360, 300, O.a), shp(200, -40, 220, 220, '#ffffff', { opacity: 0.12, radius: 110 }), txt(O.e, 20, 50, 320, 70, { fontSize: 56, align: 'center' }),
    txt(O.head, 20, 135, 320, 90, { fontSize: 34, fontWeight: '800', color: '#ffffff', align: 'center' }), txt(O.msg, 30, 335, 300, 70, { fontSize: 14, color: mc, align: 'center' }),
    txt('Host Name', 20, 420, 320, 34, { fontSize: 26, fontFamily: 'Script', color: O.a, align: 'center' }), txt(det, 20, 470, 320, 80, { fontSize: 15, color: tc, align: 'center', fontWeight: '600' }),
    shp(60, 570, 240, 44, O.a, { radius: 22 }), txt(rsvp, 60, 583, 240, 20, { fontSize: 13, color: '#ffffff', align: 'center', fontWeight: '700' }),
  ] },
  { w: 360, h: 500, name: 'Band', build: (O, tc, mc) => [
    txt(O.e, 20, 24, 80, 50, { fontSize: 32 }), txt(O.e, 260, 24, 80, 50, { fontSize: 32, align: 'right' }), txt(O.head, 20, 80, 320, 50, { fontSize: 30, fontFamily: 'Serif', fontWeight: '700', color: O.a, align: 'center' }),
    txt(O.msg, 36, 140, 288, 56, { fontSize: 13, color: mc, align: 'center' }), txt('Host Name', 20, 210, 320, 30, { fontSize: 22, fontFamily: 'Script', color: tc, align: 'center' }),
    shp(0, 300, 360, 200, O.a), txt(det, 20, 322, 320, 80, { fontSize: 15, color: '#ffffff', align: 'center', fontWeight: '700' }), shp(130, 420, 100, 1.5, '#ffffff'), txt(rsvp, 20, 436, 320, 20, { fontSize: 12, color: '#ffffff', align: 'center' }),
  ] },
];

const invitationHostNames = {
  'Birthday Bash': 'Birthday Name',
  Wedding: 'Partner One & Partner Two',
  Nikkah: 'Partner One & Partner Two',
  Walima: 'Partner One & Partner Two',
  'Eid Mubarak': 'Family & Friends',
  Anniversary: 'Couple Names',
  Engagement: 'Partner One & Partner Two',
  'Baby Shower': 'Parents-to-be',
  Graduation: 'Graduate Name',
  'Party Night': 'Host Name',
  Congratulations: 'Celebrating Name',
  'Thank You': 'Your Name',
  Housewarming: 'New Homeowners',
  'Get Well Soon': 'Your Family',
  'New Year': 'Host Name',
  'Ramadan Kareem': 'Host Name',
  'Mehndi Night': 'Bride Name',
  Farewell: 'Colleague Name',
  Welcome: 'Host Name',
  Aqiqah: 'Parents’ Names',
};

const expandedInvitationCopy = {
  Wedding: { head: 'Together Forever', msg: 'With their families, the couple invite you to share in their wedding day.', host: 'Partner One & Partner Two' },
  Engagement: { head: 'The Next Chapter', msg: 'Join the couple and their families to celebrate their engagement.', host: 'Partner One & Partner Two' },
  Birthday: { head: 'A Sweet Celebration', msg: 'Join us for a birthday celebration filled with good company and happy memories.', host: 'Birthday Name' },
  Anniversary: { head: 'Still Choosing Us', msg: 'Celebrate another year of love, laughter, and life shared together.', host: 'Couple Names' },
  'Bridal Shower': { head: 'A Shower of Love', msg: 'Join us to celebrate the bride-to-be before her wedding day.', host: 'Bride Name' },
  'Baby Shower': { head: 'Our Little Miracle', msg: 'Celebrate the parents-to-be and welcome their growing family.', host: 'Parents-to-be' },
  Graduation: { head: 'A New Chapter Begins', msg: 'Celebrate this milestone and the graduate’s next adventure.', host: 'Graduate Name' },
  Eid: { head: 'Eid Mubarak', msg: 'Join family and friends for a gathering of gratitude, good food, and Eid joy.', host: 'Family & Friends' },
  Ramadan: { head: 'Ramadan Kareem', msg: 'Gather with us in the spirit of reflection, generosity, and community.', host: 'Host Name' },
  'Iftar Party': { head: 'An Evening of Iftar', msg: 'Break the fast together over a shared meal and warm conversation.', host: 'Host Name' },
  'Dinner Party': { head: 'Dinner Is Served', msg: 'You are invited to an evening of good food and even better company.', host: 'Host Name' },
  'Corporate Event': { head: 'An Evening Together', msg: 'Company Name invites you to connect with colleagues and industry peers.', host: 'Company Name' },
  'Business Opening': { head: 'A New Beginning', msg: 'Celebrate the opening of our new business and be among our first guests.', host: 'Business Name' },
  Conference: { head: 'Ideas in Motion', msg: 'Join speakers and peers for a day of learning, conversation, and new ideas.', host: 'Event Organizers' },
  'Graduation Party': { head: 'The Tassel Is Turned', msg: 'Celebrate the graduate’s hard work and the bright road ahead.', host: 'Graduate Name' },
  Housewarming: { head: 'A Place to Call Home', msg: 'Come see our new home and help us celebrate a fresh beginning.', host: 'New Homeowners' },
  'Family Gathering': { head: 'Together Again', msg: 'Bring the family together for a day of stories, food, and connection.', host: 'The Family' },
  "Kids' Party": { head: 'Let’s Celebrate!', msg: 'Join us for games, treats, and a joyful celebration for the kids.', host: 'Birthday Name' },
  'Religious Celebration': { head: 'A Day of Blessing', msg: 'Gather with our community in faith, gratitude, and fellowship.', host: 'Host Name' },
  'Cultural Celebration': { head: 'A Celebration of Heritage', msg: 'Share traditions, music, and food with our community.', host: 'Host Name' },
  Nikkah: { head: 'A Promise Before God', msg: 'With the blessings of Allah, the couple invite you to witness their Nikkah.', host: 'Partner One & Partner Two' },
  Walima: { head: 'A Walima Gathering', msg: 'Join the newlyweds and their families for a joyful Walima reception.', host: 'Partner One & Partner Two' },
  Mehndi: { head: 'An Evening of Mehndi', msg: 'Celebrate with music, henna, and family before the wedding day.', host: 'Bride Name' },
  'New Year': { head: 'Welcome the New Year', msg: 'Count down with us and celebrate the promise of a fresh beginning.', host: 'Host Name' },
  Retirement: { head: 'A Career Celebrated', msg: 'Join us to honor a remarkable career and wish our colleague well.', host: 'Honoree Name' },
  'Community Gathering': { head: 'Neighbors Together', msg: 'Meet, share, and celebrate the people who make our community home.', host: 'Community Hosts' },
  Christmas: { head: 'Merry Christmas', msg: 'Gather for a cheerful evening of festive treats, warm wishes, and holiday joy.', host: 'Family & Friends' },
  'Football Party': { head: 'Game Day Celebration', msg: 'Join us for a lively football gathering with friends, food, and friendly competition.', host: 'Team Host' },
};

const invitationLayoutNames = [
  'Gilded Frame', 'Modern Pavilion', 'Split Column', 'Editorial Rail', 'Garden Arch',
  'Grand Medallion', 'Gallery Card', 'Color Block', 'Open Geometry', 'Classic Suite',
  'Botanical Edge', 'Formal Crest', 'Two-Panel Story', 'Signature Card', 'Modern Columns',
];
const invitationCanvasSizes = [
  [360, 500], [400, 400], [500, 350], [360, 640], [420, 560],
];
const invitationDetails = 'Saturday, 12 December 2026\n7:00 PM onwards\nVenue Name, City';
const invitationRsvp = 'RSVP: +92 300 0000000';
const invitationGreetingDetails = {
  Congratulations: {
    details: 'Celebrating your achievement\nWith admiration and best wishes',
    rsvp: 'With pride, Your Family',
  },
  'Thank You': {
    details: 'Your kindness means so much\nThank you for being there',
    rsvp: 'With gratitude, Your Name',
  },
  'Get Well Soon': {
    details: 'Sending healing thoughts\nWishing you a gentle recovery',
    rsvp: 'With love, Your Family',
  },
  Welcome: {
    details: 'We are delighted you are here\nMay you feel right at home',
    rsvp: 'Warmly, Your Hosts',
  },
};

const invitationOccasionArt = {
  'Birthday Bash': ['🎂', '🎈', '🎉'],
  Birthday: ['🎂', '🎈', '✨'],
  Wedding: ['💐', '💍', '♥'],
  Engagement: ['💍', '♥', '🌸'],
  'Bridal Shower': ['💐', '🩷', '✨'],
  Nikkah: ['🌙', '💍', '♥'],
  Walima: ['🌙', '💐', '♥'],
  'Baby Shower': ['🧸', '🍼', '☁'],
  Aqiqah: ['🧸', '🍼', '⭐'],
  Graduation: ['🎓', '🏆', '✨'],
  'Graduation Party': ['🎓', '🏆', '🎉'],
  Eid: ['☪', '⭐', '🌙'],
  'Eid Mubarak': ['☪', '⭐', '🌙'],
  Ramadan: ['🌙', '⭐', '☪'],
  'Iftar Party': ['🌙', '🍽', '⭐'],
  Anniversary: ['♥', '💐', '✨'],
  Mehndi: ['🌿', '🪷', '✨'],
  'Mehndi Night': ['🌿', '🪷', '✨'],
  'Kids\' Party': ['🎈', '🧸', '🎉'],
  'Party Night': ['🎉', '🎈', '✨'],
  'Dinner Party': ['🍽', '🥂', '✨'],
  'Corporate Event': ['🏢', '🤝', '✨'],
  'Business Opening': ['🎉', '🏢', '✨'],
  Conference: ['🎤', '💡', '✨'],
  Housewarming: ['🏠', '🔑', '🌿'],
  'Family Gathering': ['👨‍👩‍👧‍👦', '♥', '🏡'],
  'Religious Celebration': ['☪', '⭐', '🌿'],
  'Cultural Celebration': ['🎨', '🎶', '🌿'],
  'New Year': ['🎆', '🎉', '🥂'],
  Christmas: ['🎅', '🎄', '🎁'],
  'Football Party': ['⚽', '🏆', '🥅'],
  Retirement: ['🏆', '🎉', '✨'],
  'Community Gathering': ['👥', '♥', '🏡'],
  Congratulations: ['🏆', '✨', '🎉'],
  'Thank You': ['🌸', '♥', '✨'],
  'Get Well Soon': ['🌻', '♥', '✨'],
  Welcome: ['🤝', '🌿', '✨'],
  Farewell: ['🤝', '🎈', '✨'],
};

const invitationOccasionIconCodePoints = {
  'Birthday Bash': 0xEA68,
  Wedding: 0xEC78,
  Nikkah: 0xED62,
  Walima: 0xED62,
  'Eid Mubarak': 0xED62,
  Anniversary: 0xEC78,
  Engagement: 0xEBA3,
  'Baby Shower': 0xEC63,
  Graduation: 0xEE5E,
  'Party Night': 0xEE8E,
  Congratulations: 0xEF03,
  'Thank You': 0xEE4C,
  Housewarming: 0xEC84,
  'Get Well Soon': 0xEE4C,
  'New Year': 0xEE8E,
  'Ramadan Kareem': 0xED62,
  'Mehndi Night': 0xEC24,
  Farewell: 0xEC5D,
  Welcome: 0xEDA4,
  Aqiqah: 0xEC63,
  Birthday: 0xEA68,
  'Bridal Shower': 0xEE4C,
  Eid: 0xED62,
  Ramadan: 0xED62,
  'Iftar Party': 0xEE37,
  'Dinner Party': 0xEE37,
  'Corporate Event': 0xEAB3,
  'Business Opening': 0xEEA9,
  Conference: 0xEB19,
  'Graduation Party': 0xEE5E,
  'Family Gathering': 0xEDA4,
  "Kids' Party": 0xEA68,
  'Religious Celebration': 0xED62,
  'Cultural Celebration': 0xEB7F,
  Christmas: 0xEC39,
  'Football Party': 0xEC2D,
  Retirement: 0xEE46,
  'Community Gathering': 0xEDA4,
  Mehndi: 0xEC24,
};
const invitationScriptCategories = new Set([
  'Wedding', 'Nikkah', 'Walima', 'Anniversary', 'Engagement', 'Baby Shower',
  'Bridal Shower', 'Mehndi', 'Mehndi Night', 'Thank You', 'Get Well Soon',
]);

function invitationOccasionIcon(category) {
  const codePoint = invitationOccasionIconCodePoints[category];
  if (!codePoint) throw new Error(`Invitation icon is missing for "${category}".`);
  return String.fromCodePoint(codePoint);
}

function getInvitationCopy(category, baseOccasion) {
  if (baseOccasion) {
    const host = invitationHostNames[category];
    if (!host) throw new Error(`Invitation host copy is missing for "${category}".`);
    return {
      category,
      head: baseOccasion.head,
      msg: baseOccasion.msg,
      host,
      ...invitationGreetingDetails[category],
    };
  }
  const copy = expandedInvitationCopy[category];
  if (!copy) throw new Error(`Invitation copy is missing for "${category}".`);
  return { category, ...copy };
}

function invitationCanvasSize(designIndex) {
  return invitationCanvasSizes[designIndex % invitationCanvasSizes.length];
}

function invitationTextColorOn(backgroundColor) {
  const channels = backgroundColor.match(/[a-f\d]{2}/gi);
  if (!channels || channels.length !== 3) {
    throw new Error(`Invalid invitation surface color: ${backgroundColor}`);
  }
  const luminance = channels
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (textLuminance) => (
    Math.max(luminance, textLuminance) + 0.05
  ) / (Math.min(luminance, textLuminance) + 0.05);
  return contrast(1) >= contrast(0) ? '#FFFFFF' : '#000000';
}

function buildInvitationElements(event, designIndex, width, height, palette) {
  const family = designIndex % invitationLayoutNames.length;
  const variation = Math.floor(designIndex / invitationLayoutNames.length);
  const variationBand = variation % 5;
  const variationCycle = variation % 3;
  const margin = 0.055 + variationBand * 0.006 + variationCycle * 0.004;
  const accent = variation % 2 === 0 ? palette.primary : palette.secondary;
  const dark = palette.dark === true;
  const foreground = dark ? '#FFFFFF' : (palette.text || '#292832');
  const muted = dark ? '#E1DCE6' : '#595864';
  const contrastOnAccent = invitationTextColorOn(accent);
  const titleFont = invitationScriptCategories.has(event.category)
    ? 'Script'
    : variationCycle === 1
      ? 'Serif'
      : variationCycle === 2
        ? 'Light'
        : family % 4 === 0
          ? 'Serif'
          : 'System';
  const elements = [];

  const addShape = (x, y, w, h, color, options = {}) => {
    elements.push(shp(
      Math.round(x * width),
      Math.round(y * height),
      Math.max(1, Math.round(w * width)),
      Math.max(1, Math.round(h * height)),
      color,
      options,
    ));
  };
  const addText = (value, box, options = {}) => {
    const [x, y, w, h] = box;
    const fontSize = options.fontSize || 14;
    elements.push(txt(value,
      Math.round(x * width),
      Math.round(y * height),
      Math.max(1, Math.round(w * width)),
      Math.max(1, Math.round(h * height)),
      {
        fontSize,
        lineHeight: Math.ceil(fontSize * 1.18),
        autoFit: true,
        minimumFontScale: 0.74,
        color: foreground,
        ...options,
      }));
  };

  const artBoxes = [];
  const m = margin;
  const wide = 1 - m * 2;
  const label = event.category.toUpperCase();
  const familyLayouts = [
    () => {
      addShape(m, m, wide, 1 - m * 2, 'transparent', { borderWidth: 1.5, borderColor: accent });
      addShape(0.39, 0.365 + variationBand * 0.004, 0.22, 0.004, accent);
      return [
        [m + 0.02, 0.09, wide - 0.04, 0.055],
        [m + 0.03, 0.19, wide - 0.06, 0.14],
        [m + 0.09, 0.37, wide - 0.18, 0.13],
        [m + 0.08, 0.53, wide - 0.16, 0.075],
        [m + 0.08, 0.64, wide - 0.16, 0.17],
        [m + 0.08, 0.85, wide - 0.16, 0.055],
      ];
    },
    () => {
      addShape(0, 0, 1, 0.33 + variationBand * 0.012, accent);
      addShape(0.08, 0.33 + variationBand * 0.012, 0.84, 0.003, palette.secondary);
      return [
        [m, 0.055, wide, 0.05],
        [m, 0.12, wide, 0.15],
        [m + 0.04, 0.37, wide - 0.08, 0.12],
        [m + 0.04, 0.52, wide - 0.08, 0.075],
        [m + 0.04, 0.63, wide - 0.08, 0.17],
        [m + 0.04, 0.84, wide - 0.08, 0.06],
      ];
    },
    () => {
      const panelWidth = 0.31 + variationBand * 0.018;
      const panelOnLeft = variationCycle !== 1;
      const panelX = panelOnLeft ? 0 : 1 - panelWidth;
      const bodyX = panelOnLeft ? panelWidth + 0.045 : 0.045;
      const bodyWidth = 1 - panelWidth - 0.09;
      addShape(panelX, 0, panelWidth, 1, accent, { invitationDecorationSurface: 'side-panel' });
      addShape(panelOnLeft ? panelWidth : 1 - panelWidth - 0.012, 0, 0.012, 1, palette.secondary);
      if (panelOnLeft) {
        artBoxes.push({ box: [0.055, 0.66, panelWidth - 0.11, 0.10], artIndex: 0 });
      } else {
        artBoxes.push(
          { box: [panelX + 0.055, 0.27, panelWidth - 0.11, 0.10], artIndex: 1 },
          { box: [panelX + 0.055, 0.65, panelWidth - 0.11, 0.10], artIndex: 2 },
        );
      }
      const left = panelOnLeft ? 0.045 : bodyX;
      const leftWidth = panelOnLeft ? panelWidth - 0.09 : bodyWidth;
      if (!panelOnLeft) {
        return [
          [bodyX, 0.08, bodyWidth, 0.05],
          [bodyX, 0.16, bodyWidth, 0.15],
          [bodyX, 0.35, bodyWidth, 0.13],
          [bodyX, 0.52, bodyWidth, 0.075],
          [bodyX, 0.63, bodyWidth, 0.17],
          [bodyX, 0.83, bodyWidth, 0.06],
        ];
      }
      return [
        [left, 0.12, leftWidth, 0.08],
        [left, 0.25, leftWidth, 0.29],
        [bodyX, 0.13, bodyWidth, 0.15],
        [bodyX, 0.32, bodyWidth, 0.075],
        [bodyX, 0.45, bodyWidth, 0.24],
        [bodyX, 0.78, bodyWidth, 0.075],
      ];
    },
    () => {
      const railWidth = 0.28 + variationBand * 0.014;
      const railOnRight = variationCycle === 2;
      const railX = railOnRight ? 1 - railWidth : 0;
      const bodyX = railOnRight ? 0.06 : railWidth + 0.06;
      const bodyWidth = 1 - railWidth - 0.12;
      addShape(railX, 0.08, railWidth, 0.84, palette.secondary, { radius: 16 });
      addShape(railX + railWidth * 0.46, 0.12, 0.06, 0.045, accent, { radius: 12 });
      const railSlotX = railX + 0.035;
      return [
        [bodyX, 0.13, bodyWidth, 0.06],
        [bodyX, 0.22, bodyWidth, 0.23],
        [bodyX, 0.47, bodyWidth, 0.12],
        [bodyX, 0.61, bodyWidth, 0.12],
        [bodyX, 0.75, bodyWidth, 0.13],
        [bodyX, 0.90, bodyWidth, 0.06],
      ];
    },
    () => {
      const inset = 0.12 + variationBand * 0.012;
      addShape(0.18, 0.08, 0.64, 0.84, 'transparent', {
        borderWidth: 1.5,
        borderColor: palette.secondary,
        radius: 0.31 * Math.min(width, height),
      });
      addShape(inset, 0.10, 1 - inset * 2, 0.012, accent);
      return [
        [inset, 0.16, 1 - inset * 2, 0.055],
        [inset, 0.25, 1 - inset * 2, 0.15],
        [inset + 0.08, 0.43, 1 - inset * 2 - 0.16, 0.12],
        [inset + 0.08, 0.58, 1 - inset * 2 - 0.16, 0.075],
        [inset + 0.07, 0.68, 1 - inset * 2 - 0.14, 0.16],
        [inset + 0.07, 0.86, 1 - inset * 2 - 0.14, 0.055],
      ];
    },
    () => {
      const circleDiameter = Math.round(Math.min(width, height) * (0.16 + variationBand * 0.006));
      const circleX = Math.round((width - circleDiameter) / 2);
      const circleY = Math.round(height * 0.055);
      const ringInset = 5;
      const circleFill = variation % 2 === 0 ? palette.secondary : palette.background;
      addShape(
        circleX / width,
        circleY / height,
        circleDiameter / width,
        circleDiameter / height,
        circleFill,
        { radius: circleDiameter / 2 },
      );
      addShape(
        (circleX + ringInset) / width,
        (circleY + ringInset) / height,
        (circleDiameter - ringInset * 2) / width,
        (circleDiameter - ringInset * 2) / height,
        'transparent',
        {
          borderWidth: 1.5,
          borderColor: palette.primary,
          radius: (circleDiameter - ringInset * 2) / 2,
        },
      );
      const iconSize = Math.round(circleDiameter * 0.52);
      const iconX = circleX + (circleDiameter - iconSize) / 2;
      const iconY = circleY + (circleDiameter - iconSize) / 2;
      addText(invitationOccasionIcon(event.category), [
        iconX / width,
        iconY / height,
        iconSize / width,
        iconSize / height,
      ], {
        invitationOccasionIcon: true,
        fontFamily: 'Ionicons',
        fontSize: Math.round(iconSize * 0.72),
        lineHeight: iconSize,
        color: palette.primary,
        align: 'center',
        minimumFontScale: 0.85,
        maxLines: 1,
      });
      addShape(0.18, 0.43, 0.64, 0.003, accent);
      return [
        [0.12, 0.265, 0.76, 0.035],
        [0.1, 0.31, 0.8, 0.12],
        [0.13, 0.46, 0.74, 0.12],
        [0.13, 0.61, 0.74, 0.075],
        [0.13, 0.71, 0.74, 0.15],
        [0.13, 0.88, 0.74, 0.05],
      ];
    },
    () => {
      const cardX = m + variationBand * 0.006;
      const cardW = 1 - cardX * 2;
      addShape(cardX, 0.12, cardW, 0.76, palette.background, {
        borderWidth: 1,
        borderColor: palette.secondary,
        radius: 12 + variationBand * 3,
      });
      addShape(cardX + 0.06, 0.18, cardW - 0.12, 0.006, accent);
      return [
        [cardX + 0.08, 0.23, cardW - 0.16, 0.055],
        [cardX + 0.07, 0.33, cardW - 0.14, 0.14],
        [cardX + 0.13, 0.51, cardW - 0.26, 0.12],
        [cardX + 0.1, 0.66, cardW - 0.2, 0.07],
        [cardX + 0.1, 0.75, cardW - 0.2, 0.13],
        [cardX + 0.1, 0.89, cardW - 0.2, 0.045],
      ];
    },
    () => {
      const bandY = 0.68 + variationBand * 0.012;
      addShape(0, bandY, 1, 1 - bandY, accent);
      addShape(0.08, 0.09, 0.17 + variationBand * 0.012, 0.012, palette.secondary);
      return [
        [0.08, 0.12, 0.84, 0.055],
        [0.08, 0.22, 0.84, 0.16],
        [0.1, 0.41, 0.8, 0.13],
        [0.1, 0.57, 0.8, 0.075],
        [0.1, bandY + 0.02, 0.8, 0.13],
        [0.1, bandY + 0.16, 0.8, 0.05],
      ];
    },
    () => {
      const split = 0.48 + variationBand * 0.018;
      addShape(split, 0.08, 0.012, 0.84, accent);
      addShape(0.08, 0.08, 0.30, 0.012, palette.secondary);
      return [
        [0.08, 0.13, split - 0.12, 0.06],
        [0.08, 0.24, split - 0.12, 0.22],
        [0.08, 0.52, split - 0.12, 0.18],
        [split + 0.06, 0.17, 0.86 - split, 0.08],
        [split + 0.06, 0.30, 0.86 - split, 0.34],
        [split + 0.06, 0.72, 0.86 - split, 0.08],
      ];
    },
    () => {
      const edge = 0.08 + variationBand * 0.008;
      addShape(edge, 0.07, 0.24, 0.012, accent);
      addShape(edge, 0.07, 0.012, 0.20, accent);
      addShape(1 - edge - 0.24, 0.91, 0.24, 0.012, palette.secondary);
      addShape(1 - edge - 0.012, 0.71, 0.012, 0.20, palette.secondary);
      return [
        [edge + 0.06, 0.13, 0.74, 0.06],
        [edge + 0.06, 0.24, 0.74, 0.15],
        [edge + 0.09, 0.43, 0.68, 0.12],
        [edge + 0.09, 0.59, 0.68, 0.075],
        [edge + 0.09, 0.70, 0.68, 0.16],
        [edge + 0.09, 0.88, 0.68, 0.05],
      ];
    },
    () => {
      addShape(0, 0, 0.075, 1, accent);
      addShape(0.10, 0.09, 0.80, 0.012, palette.secondary);
      addShape(0.10, 0.91, 0.80, 0.012, palette.secondary);
      return [
        [0.12, 0.14, 0.76, 0.055],
        [0.12, 0.25, 0.76, 0.14],
        [0.16, 0.43, 0.68, 0.13],
        [0.16, 0.59, 0.68, 0.075],
        [0.16, 0.70, 0.68, 0.15],
        [0.16, 0.87, 0.68, 0.05],
      ];
    },
    () => {
      addShape(0, 0, 1, 0.26, accent);
      addShape(0.08, 0.30, 0.84, 0.62, 'transparent', {
        borderWidth: 1.5,
        borderColor: palette.secondary,
        radius: 8,
      });
      return [
        [0.08, 0.06, 0.84, 0.05],
        [0.08, 0.12, 0.84, 0.12],
        [0.14, 0.36, 0.72, 0.12],
        [0.14, 0.51, 0.72, 0.075],
        [0.14, 0.61, 0.72, 0.17],
        [0.14, 0.82, 0.72, 0.06],
      ];
    },
    () => {
      addShape(0.49, 0.10, 0.012, 0.80, accent);
      addShape(0.06, 0.08, 0.37, 0.012, palette.secondary);
      addShape(0.57, 0.08, 0.37, 0.012, palette.secondary);
      return [
        [0.06, 0.14, 0.37, 0.07],
        [0.06, 0.25, 0.37, 0.23],
        [0.06, 0.53, 0.37, 0.22],
        [0.57, 0.17, 0.37, 0.08],
        [0.57, 0.31, 0.37, 0.37],
        [0.57, 0.72, 0.37, 0.08],
      ];
    },
    () => {
      addShape(0.08, 0.08, 0.84, 0.84, 'transparent', {
        borderWidth: 1,
        borderColor: accent,
        radius: 22,
      });
      addShape(0.10, 0.12, 0.80, 0.12, palette.secondary, { radius: 16 });
      addShape(0.36, 0.88, 0.28, 0.012, accent);
      return [
        [0.13, 0.15, 0.74, 0.055],
        [0.13, 0.29, 0.74, 0.13],
        [0.17, 0.46, 0.66, 0.12],
        [0.17, 0.61, 0.66, 0.075],
        [0.17, 0.71, 0.66, 0.14],
        [0.17, 0.87, 0.66, 0.05],
      ];
    },
    () => {
      addShape(0, 0.72, 1, 0.28, accent);
      addShape(0.08, 0.08, 0.84, 0.012, palette.secondary);
      return [
        [0.08, 0.12, 0.84, 0.055],
        [0.08, 0.22, 0.84, 0.14],
        [0.10, 0.40, 0.80, 0.13],
        [0.10, 0.56, 0.80, 0.075],
        [0.10, 0.65, 0.80, 0.13],
        [0.10, 0.84, 0.80, 0.06],
      ];
    },
  ];

  const baseBoxes = familyLayouts[family]();
  const art = invitationOccasionArt[event.category] || invitationOccasionArt[event.category.replace(/ Party$/, '')] || ['✨', '♥'];
  artBoxes.forEach(({ box, artIndex }) => {
    addText(art[artIndex], box, {
      invitationDecoration: true,
      fontSize: 26,
      align: 'center',
      color: palette.primary,
      minimumFontScale: 0.8,
      maxLines: 1,
    });
  });
  const layoutInset = variationBand * 0.006;
  const boxLineHeights = [
    10,
    30 + (family % 3) * 2,
    13,
    20,
    13,
    11,
  ].map((fontSize) => Math.ceil(fontSize * 1.18));
  const boxes = baseBoxes.map(([x, y, w, h], index) => [
    x + (variationCycle === 1 ? 0.035 : 0) + layoutInset,
    y + layoutInset,
    w - (variationCycle === 1 ? 0.055 : 0) - layoutInset * 2,
    Math.max(h - layoutInset * 2, (boxLineHeights[index] + 1) / height),
  ]);
  if (variationCycle === 1) addShape(0, 0, 0.03, 1, accent);
  const align = variationCycle === 1 ? 'left' : variationCycle === 2 ? 'right' : 'center';
  const bannerText = family === 1 || family === 11 || (family === 2 && variationCycle !== 1);
  addText(label, boxes[0], {
    fontSize: 10,
    fontWeight: '700',
    align,
    color: bannerText ? contrastOnAccent : accent,
  });
  addText(event.head, boxes[1], {
    fontSize: 30 + (family % 3) * 2,
    fontWeight: '700',
    fontFamily: titleFont,
    align,
    color: bannerText ? contrastOnAccent : dark ? '#FFFFFF' : palette.primary,
    maxLines: family === 3 ? 4 : 3,
  });
  addText(event.msg, boxes[2], { fontSize: 13, align, color: muted, maxLines: 4 });
  addText(event.host, boxes[3], {
    fontSize: 20,
    fontWeight: '600',
    fontFamily: variationCycle === 2 ? 'Serif' : 'System',
    align,
    maxLines: family === 3 ? 3 : 2,
  });
  addText(event.details || invitationDetails, boxes[4], { fontSize: 13, fontWeight: '600', align, maxLines: 4 });
  addText(event.rsvp || invitationRsvp, boxes[5], { fontSize: 11, fontWeight: '600', align, color: muted, maxLines: 2 });
  return elements;
}

const resumeNames = ['Professional', 'Modern', 'Minimal', 'Corporate', 'Creative', 'Academic', 'Executive', 'Technical', 'Fresher', 'Two-column', 'Single-column', 'Colorful', 'Monochrome', 'Editorial', 'Classic', 'Contemporary', 'Portfolio', 'Clean', 'Bold', 'Structured'];
const cardNames = ['Minimalist', 'Corporate', 'Luxury', 'Creative', 'Elegant', 'Colorful', 'Tech', 'Photography', 'Modern', 'Classic', 'Studio', 'Executive', 'Artisan', 'Monogram', 'Founder', 'Consultant', 'Architect', 'Designer', 'Editorial', 'Signature'];
export const TEMPLATE_BADGES = {
  free: { label: 'FREE', backgroundColor: '#EEF2F7', color: '#334155', borderColor: '#D8E0EA' },
  mostUsed: { label: 'MOST USED', backgroundColor: '#EDE9FE', color: '#5B45A8', borderColor: '#D8CCFA' },
  inTrend: { label: 'IN TREND', backgroundColor: '#DDF5EF', color: '#176B5B', borderColor: '#B9E8DA' },
  hot: { label: 'HOT', backgroundColor: '#FCE7E5', color: '#B43B35', borderColor: '#F6C9C4' },
  soonToBePremium: { label: 'SOON TO BE PREMIUM', backgroundColor: '#FFF2D6', color: '#8A5A10', borderColor: '#F2D99F' },
};
const FEATURED_TEMPLATE_BADGES = {
  resume: { mostUsed: [0, 1, 8], inTrend: [2, 11, 15], hot: [4, 6], soonToBePremium: [13] },
  card: { mostUsed: [0, 1, 8], inTrend: [6, 13, 17], hot: [2, 14], soonToBePremium: [18] },
  invite: { mostUsed: [0, 1, 4], inTrend: [6, 14, 16], hot: [2, 15], soonToBePremium: [19] },
};
function getTemplateBadge(appType, index) {
  const assignments = FEATURED_TEMPLATE_BADGES[appType];
  const type = Object.keys(assignments).find((badgeType) => assignments[badgeType].includes(index)) || 'free';
  return { type, ...TEMPLATE_BADGES[type] };
}

function variantElements(elements, variant, kind, width, height, primary, secondary) {
  if (variant === 0) return kind === 'card'
    ? polishCardElements(elements, width, height)
    : elements;
  if (kind === 'card' && variant === 1) {
    if (width < height) {
      return makeLandscapeCardVariant(elements, 350, 200, primary, secondary);
    }
    return makePortraitCardVariant(elements, width, height, primary, secondary);
  }
  if (variant === 1) {
    const mirrored = elements.map((e) => ({
      ...e,
      x: Math.round(width - e.x - e.w),
      align: e.type === 'text' ? (e.align === 'left' ? 'right' : e.align === 'right' ? 'left' : e.align) : e.align,
    }));
    return kind === 'invite' ? [{ id: uid(), type: 'shape', x: 0, y: 0, w: width, h: 10, bg: primary, ...base }, ...mirrored] : mirrored;
  }
  if (variant === 2) {
    const scale = kind === 'resume' ? 0.9 : 0.84;
    const insetX = Math.round((width * (1 - scale)) / 2);
    const insetY = Math.round((height * (1 - scale)) / 2);
    const scaled = elements.map((e) => ({ ...e, x: Math.round(insetX + e.x * scale), y: Math.round(insetY + e.y * scale), w: Math.max(1, Math.round(e.w * scale)), h: Math.max(1, Math.round(e.h * scale)), ...(e.type === 'text' ? { fontSize: Math.max(6, Math.round(e.fontSize * scale)) } : {}) }));
    const frame = kind === 'resume'
      ? [{ id: uid(), type: 'shape', x: 0, y: 0, w: 8, h: height, bg: primary, ...base }, { id: uid(), type: 'shape', x: 24, y: 24, w: width - 48, h: 2, bg: secondary, ...base }]
      : [{ id: uid(), type: 'shape', x: 6, y: 6, w: width - 12, h: height - 12, bg: 'transparent', borderWidth: 2, borderColor: primary, radius: 0, ...base }];
    return kind === 'card'
      ? polishCardElements([...frame, ...scaled], width, height)
      : [...frame, ...scaled];
  }
  if (kind === 'resume') {
    const result = elements.map((e) => e.type === 'text' && e.y < 180 && e.w > 120
      ? { ...e, x: 36, w: width - 72, align: 'center' }
      : e);
    return [{ id: uid(), type: 'shape', x: 0, y: 0, w: width, h: 8, bg: primary, ...base }, ...result];
  }
  if (kind === 'card') {
    const mirrored = elements.map((element) => ({
      ...element,
      x: Math.max(0, Math.round(width - element.x - element.w)),
      align: element.type === 'text'
        ? (element.align === 'left' ? 'right' : element.align === 'right' ? 'left' : element.align)
        : element.align,
    }));
    return polishCardElements(mirrored, width, height);
  }
  return elements.map((e) => e.type === 'text'
    ? { ...e, x: 14, w: width - 28, align: 'center' }
    : e);
}

/* ============================ REGISTRY ============================ */
export const TEMPLATES = [];
for (let layoutIndex = 0; layoutIndex < 5; layoutIndex += 1) {
  for (let paletteIndex = 0; paletteIndex < resumePalettes.length; paletteIndex += 1) {
    const designIndex = layoutIndex * resumePalettes.length + paletteIndex;
    const category = resumeNames[designIndex];
    const palette = resumePalettes[paletteIndex];
    const composition = getResumeCompositionIndex(designIndex, category);
    TEMPLATES.push({
      id: `resume-${layoutIndex + 1}-${paletteIndex + 1}`,
      appType: 'resume',
      category,
      name: `${category} · ${getResumeCompositionName(designIndex, category)}`,
      tier: 'free',
      badge: getTemplateBadge('resume', designIndex),
      width: W,
      height: H,
      background: '#FFFFFF',
      palette: { primary: palette.pri, secondary: palette.sec },
      build: () => buildResumeComposition(designIndex, category, palette),
    });
  }
}
cardLayouts.forEach((L, i) => cardPalettes.forEach((P, j) => {
  const variant = j;
  const designIndex = i * cardPalettes.length + j;
  const width = variant === 1 ? L.h : L.w;
  const height = variant === 1 ? L.w : L.h;
  const id = `card-${i + 1}-${j + 1}`;
  TEMPLATES.push({
    id, appType: 'card', category: cardNames[i * 4 + j], name: `${cardNames[i * 4 + j]} ${CARD_DESIGN_NAMES[designIndex % CARD_DESIGN_NAMES.length]}`, tier: 'free', badge: getTemplateBadge('card', designIndex), width, height,
    background: id === 'card-3-4'
      ? '#12243A'
      : id === 'card-2-1'
        ? '#0B1930'
        : businessCardBackground(P, designIndex),
    palette: { primary: P.pri, secondary: P.sec },
    build: () => id === 'card-3-4'
      ? buildRedesignedBusinessCard(width, height)
      : id === 'card-2-1'
        ? buildRedesignedBusinessCard(width, height, true)
        : buildBusinessCardComposition(L.build(P), width, height, P, designIndex),
  });
}));
occasions.forEach((O, i) => {
  const [width, height] = invitationCanvasSize(i);
  const event = getInvitationCopy(O.n, O);
  const palette = {
    primary: O.a,
    secondary: O.dark ? '#C9B6D7' : '#E5D7DF',
    background: O.bg,
    text: O.dark ? '#FFFFFF' : '#292832',
    dark: O.dark === true,
  };
  TEMPLATES.push({
    id: `invite-${i + 1}`,
    appType: 'invite',
    category: O.n,
    name: `${O.n} · ${invitationLayoutNames[i % invitationLayoutNames.length]} ${Math.floor(i / invitationLayoutNames.length) + 1}`,
    tier: 'free',
    badge: getTemplateBadge('invite', i),
    width,
    height,
    background: O.bg,
    palette: { primary: O.a, secondary: palette.secondary },
    build: () => buildInvitationElements(event, i, width, height, palette),
  });
});

const expandedCatalog = {
  resume: [
    'Modern Professional', 'Minimalist', 'Corporate', 'Creative', 'Executive',
    'ATS-Friendly', 'Student', 'Fresh Graduate', 'Experienced Professional',
    'Software Developer', 'Information Technology', 'Business Management',
    'Marketing', 'Sales', 'Education', 'Teaching', 'Engineering',
    'Healthcare', 'Finance', 'Accounting', 'Freelance', 'Remote Work',
    'Academic', 'Research', 'International', 'Project Management',
  ],
  card: [
    'Corporate', 'Minimalist', 'Luxury', 'Modern Professional', 'Creative',
    'Technology', 'Real Estate', 'Marketing Agency', 'Photography', 'Freelance',
    'Personal Branding', 'Beauty Salon', 'Restaurant', 'Construction',
    'Engineering', 'Consulting', 'Finance', 'Retail', 'Small Business',
    'Architecture', 'Wellness', 'Legal Services', 'Education', 'Events',
    'Interior Design', 'Startup',
  ],
  invite: [
    'Wedding', 'Engagement', 'Birthday', 'Anniversary', 'Bridal Shower',
    'Baby Shower', 'Graduation', 'Eid', 'Ramadan', 'Iftar Party',
    'Dinner Party', 'Corporate Event', 'Business Opening', 'Conference',
    'Graduation Party', 'Housewarming', 'Family Gathering', "Kids' Party",
    'Religious Celebration', 'Cultural Celebration', 'Nikkah', 'Walima',
    'Mehndi', 'New Year', 'Christmas', 'Football Party',
  ],
};
const expandedLayoutNames = [
  'Editorial', 'Asymmetric', 'Framed', 'Centered', 'Split Rail',
];
const expandedPalettes = {
  resume: [
    { primary: '#244B5A', secondary: '#E4EFF0', background: '#FFFFFF', text: '#263238' },
    { primary: '#6A3F68', secondary: '#F1E8F0', background: '#FFFCFE', text: '#322B32' },
    { primary: '#42634F', secondary: '#E8EFE9', background: '#FFFFFF', text: '#29332C' },
    { primary: '#9A5A36', secondary: '#F6EDE6', background: '#FFFEFC', text: '#342C27' },
    { primary: '#34466D', secondary: '#E9EDF5', background: '#FFFFFF', text: '#282D38' },
  ],
  card: [
    { primary: '#173F5F', secondary: '#A8C7D8', background: '#F7FAFC', text: '#25323A' },
    { primary: '#6D365F', secondary: '#D7B5CE', background: '#FFFAFD', text: '#332A31' },
    { primary: '#315B48', secondary: '#B5D0BE', background: '#F8FCF8', text: '#26332A' },
    { primary: '#9A4E2E', secondary: '#E7B99E', background: '#FFFAF6', text: '#362C27' },
    { primary: '#374151', secondary: '#AAB2BF', background: '#F9FAFB', text: '#252932' },
  ],
  invite: [
    { primary: '#9C5267', secondary: '#F7E8EC', background: '#FFFBFC', text: '#4A343B' },
    { primary: '#99733A', secondary: '#F5EEDC', background: '#FFFEF9', text: '#433A2D' },
    { primary: '#356B61', secondary: '#E4F0EC', background: '#FAFEFC', text: '#2D3C37' },
    { primary: '#566B9C', secondary: '#E9EDF7', background: '#FBFCFF', text: '#30374A' },
    { primary: '#985A36', secondary: '#F5E9DC', background: '#FFFCF8', text: '#46352A' },
  ],
};

function expandedElements(elements, kind, width, height, palette, sourcePalette, layoutIndex) {
  const mode = layoutIndex % 13;
  const variation = Math.floor(layoutIndex / 13);
  const mapColor = (color, role) => {
    if (color === '#ffffff' || color === '#FFFFFF') {
      return role === 'text' ? palette.text : palette.background;
    }
    if (color === sourcePalette.primary) return palette.primary;
    if (color === sourcePalette.secondary) return palette.secondary;
    return color;
  };
  let result = elements.map((element) => ({
    ...element,
    color: element.color ? mapColor(element.color, 'text') : element.color,
    bg: element.bg ? mapColor(element.bg, 'shape') : element.bg,
    borderColor: element.borderColor ? mapColor(element.borderColor, 'border') : element.borderColor,
  }));
  const inset = 12 + variation * 5 + (layoutIndex % 4) * 2;
  const railWidth = 8 + (layoutIndex % 4) * 3;

  if (mode === 0 || mode === 7) {
    const scale = mode === 0 ? 0.94 : 0.88;
    result = result.map((element) => ({
      ...element,
      x: Math.round(inset + element.x * scale),
      y: Math.round(inset + element.y * scale),
      w: Math.max(1, Math.round(element.w * scale)),
      h: Math.max(1, Math.round(element.h * scale)),
      ...(element.type === 'text'
        ? { fontSize: Math.max(7, Math.round(element.fontSize * scale)) }
        : {}),
    }));
    result.unshift(shp(5, 5, width - 10, height - 10, 'transparent', {
      borderWidth: mode === 0 ? 1 : 2,
      borderColor: palette.primary,
    }));
  } else if (mode === 1) {
    result = result.map((element) => ({
      ...element,
      x: Math.max(railWidth, Math.round(width - element.x - element.w)),
      ...(element.type === 'text'
        ? { align: element.align === 'left' ? 'right' : element.align === 'right' ? 'left' : element.align }
        : {}),
    }));
    result.unshift(shp(0, 0, railWidth, height, palette.primary));
  } else if (mode === 2 || mode === 8) {
    const railX = mode === 2 ? 0 : width - railWidth;
    result = result.map((element) => ({
      ...element,
      x: Math.max(mode === 2 ? railWidth + 4 : 0, Math.round(element.x + (mode === 2 ? railWidth : -railWidth / 2))),
      w: Math.max(1, Math.min(element.w, width - element.x - railWidth / 2)),
    }));
    result.unshift(shp(railX, 0, railWidth, height, palette.primary));
    result.unshift(shp(
      mode === 2 ? railWidth + 8 : width - railWidth - 14,
      0,
      2,
      height,
      palette.secondary,
    ));
  } else if (mode === 3 || mode === 9) {
    result = result.map((element) => element.type === 'text'
      ? {
        ...element,
        x: Math.max(12, Math.round(element.x * 0.88 + width * 0.06)),
        w: Math.max(20, Math.round(element.w * 0.88)),
        align: mode === 3 ? 'center' : element.align,
        ...(element.y < height * 0.23
          ? { fontFamily: mode === 3 ? 'Serif' : element.fontFamily, fontWeight: '700' }
          : {}),
      }
      : element);
    result.unshift(shp(0, 0, width, 9 + (layoutIndex % 5) * 3, palette.primary));
  } else if (mode === 4 || mode === 10) {
    result = result.map((element, index) => {
      const offset = (index % 2 === 0 ? 1 : -1) * (8 + layoutIndex % 9);
      return {
        ...element,
        x: Math.max(0, Math.min(width - element.w, Math.round(element.x + offset))),
        ...(element.type === 'text' && index % 3 === 0
          ? { fontFamily: 'Serif', color: palette.primary }
          : {}),
      };
    });
    result.unshift(shp(0, height - 12 - (layoutIndex % 5), width, 12 + (layoutIndex % 5), palette.primary));
  } else if (mode === 5 || mode === 11) {
    const center = width / 2;
    result = result.map((element) => {
      const left = element.x + element.w / 2 < center;
      return {
        ...element,
        x: Math.round(left
          ? Math.max(inset, element.x * 0.82)
          : Math.min(width * 0.54, element.x * 0.9 + width * 0.08)),
        w: Math.max(24, Math.round(Math.min(element.w * 0.9, width * 0.42))),
      };
    });
    result.unshift(shp(Math.round(center - 1), inset, 2, height - inset * 2, palette.secondary));
  } else {
    result = result.map((element, index) => {
      const isText = element.type === 'text';
      const rowOffset = ((index % 4) - 1.5) * (3 + layoutIndex % 4);
      return {
        ...element,
        y: Math.max(0, Math.min(height - element.h, Math.round(element.y + rowOffset))),
        ...(isText
          ? {
            fontFamily: layoutIndex % 2 === 0 ? 'Serif' : element.fontFamily,
            fontSize: Math.max(7, Math.round(element.fontSize * (index % 3 === 0 ? 1.08 : 0.96))),
            color: index % 4 === 0 ? palette.primary : element.color,
          }
          : {}),
      };
    });
    result.unshift(shp(inset, 0, width - inset * 2, 4 + layoutIndex % 6, palette.primary));
    result.unshift(shp(inset, height - 5, width - inset * 2, 2, palette.secondary));
  }

  if (kind === 'invite' && layoutIndex % 3 === 1) {
    result.unshift(shp(
      Math.round(width * 0.08),
      Math.round(height * 0.08),
      Math.round(width * 0.84),
      Math.round(height * 0.84),
      'transparent',
      { borderWidth: 1 + variation, borderColor: palette.secondary, radius: 8 + layoutIndex % 12 },
    ));
  }
  return result.map((element) => element.type === 'text'
    ? {
      ...element,
      x: Math.max(0, Math.min(width - element.w, element.x)),
      y: Math.max(0, Math.min(height - element.h, element.y)),
      w: Math.min(width, element.w),
      h: Math.min(height, element.h),
    }
    : element);
}

for (const appType of ['resume', 'card', 'invite']) {
  const sourceTemplates = TEMPLATES.filter((template) => template.appType === appType);
  for (let catalogIndex = 0; catalogIndex < 26; catalogIndex += 1) {
    const category = expandedCatalog[appType][catalogIndex];
    for (let paletteIndex = 0; paletteIndex < expandedPalettes[appType].length; paletteIndex += 1) {
      const layoutIndex = catalogIndex * expandedPalettes[appType].length + paletteIndex;
      const source = appType === 'resume' || appType === 'invite'
        ? null
        : sourceTemplates[layoutIndex % sourceTemplates.length];
      const palette = expandedPalettes[appType][paletteIndex];
      const designIndex = 20 + layoutIndex;
      const invitation = appType === 'invite' ? getInvitationCopy(category) : null;
      const [invitationWidth, invitationHeight] = appType === 'invite'
        ? invitationCanvasSize(designIndex)
        : [0, 0];
      const appLayout = appType === 'card'
        ? CARD_DESIGN_NAMES[designIndex % CARD_DESIGN_NAMES.length]
        : appType === 'invite'
          ? invitationLayoutNames[designIndex % invitationLayoutNames.length]
          : getResumeCompositionName(designIndex, category);
      const moduleLabel = appType === 'resume'
        ? 'Resume'
        : appType === 'card'
          ? 'Business Card'
          : 'Invitation';
      const background = appType === 'invite'
        ? palette.background
        : appType === 'card'
          ? palette.background
          : '#FFFFFF';
      const cardPortrait = appType === 'card' && paletteIndex % 2 === 1;
      const width = appType === 'invite'
        ? invitationWidth
        : appType === 'card'
          ? (cardPortrait ? 200 : 350)
          : W;
      const height = appType === 'invite'
        ? invitationHeight
        : appType === 'card'
          ? (cardPortrait ? 350 : 200)
          : H;
      TEMPLATES.push({
        id: `${appType}-expanded-${catalogIndex + 1}-${paletteIndex + 1}`,
        appType,
        category,
        name: appType === 'invite'
          ? `${moduleLabel} · ${category} ${appLayout} ${Math.floor(designIndex / invitationLayoutNames.length) + 1}`
          : `${category} · ${appLayout}`,
        tier: 'free',
        badge: getTemplateBadge(
          appType,
          catalogIndex * expandedPalettes[appType].length + paletteIndex + 20,
        ),
        width,
        height,
        background: appType === 'card'
          ? businessCardBackground(palette, designIndex)
          : background,
        palette: { primary: palette.primary, secondary: palette.secondary },
        build: () => appType === 'resume'
          ? buildResumeComposition(designIndex, category, {
            pri: palette.primary,
            sec: palette.secondary,
            txt: palette.text,
          })
          : appType === 'card'
            ? buildBusinessCardComposition(source.build(), width, height, palette, designIndex)
            : buildInvitationElements(invitation, designIndex, width, height, {
              ...palette,
              dark: false,
            }),
      });
    }
  }
}

const CARD_TEMPLATE_PRIORITY = [
  'card-3-1', 'card-2-1', 'card-4-1', 'card-3-4', 'card-2-4',
  'card-4-4', 'card-3-2', 'card-2-2', 'card-4-2', 'card-3-3',
  'card-2-3', 'card-4-3', 'card-1-4', 'card-1-2', 'card-1-3',
  'card-expanded-3-1', 'card-expanded-6-2', 'card-expanded-9-3',
  'card-expanded-12-4', 'card-expanded-15-5',
];

const INVITATION_TEMPLATE_PRIORITY = [
  'invite-2', 'invite-3', 'invite-6', 'invite-7', 'invite-expanded-1-1',
  'invite-1', 'invite-17', 'invite-4', 'invite-8', 'invite-9',
  'invite-expanded-2-1', 'invite-expanded-5-1', 'invite-expanded-6-1',
  'invite-expanded-7-1', 'invite-expanded-21-1', 'invite-expanded-22-1',
  'invite-expanded-3-1', 'invite-expanded-4-1', 'invite-expanded-23-1',
  'invite-5',
];
const INVITATION_LAYOUT_PRIORITY = [4, 5, 1, 6, 0, 7, 9, 2, 8, 3, 10, 11, 12, 13, 14];
const INVITATION_LAYOUT_RANK = new Map(
  INVITATION_LAYOUT_PRIORITY.map((layout, index) => [layout, index]),
);

const RESUME_TEMPLATE_PRIORITY = [
  'resume-expanded-6-1',
  'resume-expanded-1-1',
  'resume-1-1',
  'resume-expanded-12-4',
  'resume-expanded-25-1',
  'resume-expanded-4-1',
  'resume-expanded-6-4',
  'resume-expanded-10-1',
  'resume-expanded-24-4',
  'resume-expanded-6-3',
  'resume-expanded-17-3',
  'resume-expanded-19-1',
  'resume-expanded-9-4',
  'resume-expanded-6-2',
  'resume-expanded-23-3',
  'resume-expanded-8-1',
  'resume-expanded-6-5',
  'resume-expanded-14-1',
  'resume-4-2',
  'resume-expanded-3-1',
];

const RESUME_CATEGORY_QUALITY = new Map([
  ['ATS-Friendly', 12],
  ['Modern Professional', 10],
  ['Professional', 9],
  ['Corporate', 9],
  ['Executive', 8],
  ['Experienced Professional', 8],
  ['Technical', 7],
  ['Software Developer', 7],
  ['Information Technology', 7],
  ['Finance', 6],
  ['Academic', 6],
  ['Fresh Graduate', 6],
  ['Minimalist', 5],
]);
const RESUME_HEADER_QUALITY = [12, 11, 9, 10, 8, 8, 8, 11, 9, 12, 10, 9, 9, 9, 10];
const RESUME_BODY_QUALITY = [14, 11, 9, 10, 10, 12, 12, 13, 11, 12, 10, 9, 10, 13, 11];

function getResumeTemplateIndex(template) {
  const parts = template.id.split('-');
  if (parts[1] === 'expanded') {
    return 20 + (Number(parts[2]) - 1) * 5 + Number(parts[3]) - 1;
  }
  return (Number(parts[1]) - 1) * 4 + Number(parts[2]) - 1;
}

function getResumeTemplateQuality(template) {
  const profile = getResumeCompositionIndex(getResumeTemplateIndex(template), template.category);
  return (RESUME_CATEGORY_QUALITY.get(template.category) || 0)
    + RESUME_HEADER_QUALITY[profile.header]
    + RESUME_BODY_QUALITY[profile.body];
}

function rankResumeTemplates(templates) {
  const priorityRanks = new Map(RESUME_TEMPLATE_PRIORITY.map((id, index) => [id, index]));
  const prioritized = templates
    .filter((template) => priorityRanks.has(template.id))
    .sort((left, right) => priorityRanks.get(left.id) - priorityRanks.get(right.id));
  const remaining = templates
    .filter((template) => !priorityRanks.has(template.id))
    .sort((left, right) => (
      getResumeTemplateQuality(right) - getResumeTemplateQuality(left)
      || getResumeTemplateIndex(left) - getResumeTemplateIndex(right)
    ));

  const ranked = [...prioritized];
  let previousProfile = prioritized.length
    ? getResumeCompositionIndex(getResumeTemplateIndex(prioritized[prioritized.length - 1]), prioritized[prioritized.length - 1].category)
    : null;

  while (remaining.length) {
    const variedIndex = remaining.findIndex((template) => {
      const profile = getResumeCompositionIndex(getResumeTemplateIndex(template), template.category);
      return !previousProfile || (
        profile.body !== previousProfile.body
        && profile.header !== previousProfile.header
      );
    });
    const next = remaining.splice(variedIndex < 0 ? 0 : variedIndex, 1)[0];
    ranked.push(next);
    previousProfile = getResumeCompositionIndex(getResumeTemplateIndex(next), next.category);
  }
  return ranked;
}
const CARD_DESIGN_PRIORITY = [3, 1, 5, 0, 8, 7, 4, 2, 12, 13, 14, 9, 6, 10, 11];
const CARD_DESIGN_RANK = new Map(CARD_DESIGN_PRIORITY.map((mode, index) => [mode, index]));

function getBusinessCardDesignIndex(template) {
  const base = /^card-(\d+)-(\d+)$/.exec(template.id);
  if (base) return (Number(base[1]) - 1) * cardPalettes.length + Number(base[2]) - 1;

  const expanded = /^card-expanded-(\d+)-(\d+)$/.exec(template.id);
  if (expanded) {
    return 20
      + (Number(expanded[1]) - 1) * expandedPalettes.card.length
      + Number(expanded[2]) - 1;
  }
  return Number.MAX_SAFE_INTEGER;
}

function compareBusinessCardTemplates(left, right) {
  const leftPriority = CARD_TEMPLATE_PRIORITY.indexOf(left.id);
  const rightPriority = CARD_TEMPLATE_PRIORITY.indexOf(right.id);
  if (leftPriority !== -1 || rightPriority !== -1) {
    if (leftPriority === -1) return 1;
    if (rightPriority === -1) return -1;
    return leftPriority - rightPriority;
  }

  const leftIndex = getBusinessCardDesignIndex(left);
  const rightIndex = getBusinessCardDesignIndex(right);
  const leftVariation = Math.floor(leftIndex / CARD_DESIGN_NAMES.length);
  const rightVariation = Math.floor(rightIndex / CARD_DESIGN_NAMES.length);
  if (leftVariation !== rightVariation) return leftVariation - rightVariation;

  const leftMode = leftIndex % CARD_DESIGN_NAMES.length;
  const rightMode = rightIndex % CARD_DESIGN_NAMES.length;
  const leftLayoutRank = CARD_DESIGN_RANK.get(leftMode) ?? Number.MAX_SAFE_INTEGER;
  const rightLayoutRank = CARD_DESIGN_RANK.get(rightMode) ?? Number.MAX_SAFE_INTEGER;
  if (leftLayoutRank !== rightLayoutRank) return leftLayoutRank - rightLayoutRank;

  const leftOrientationRank = left.width >= left.height ? 0 : 1;
  const rightOrientationRank = right.width >= right.height ? 0 : 1;
  if (leftOrientationRank !== rightOrientationRank) return leftOrientationRank - rightOrientationRank;

  return leftIndex - rightIndex || left.id.localeCompare(right.id);
}

function getInvitationDesignIndex(template) {
  const base = /^invite-(\d+)$/.exec(template.id);
  if (base) return Number(base[1]) - 1;

  const expanded = /^invite-expanded-(\d+)-(\d+)$/.exec(template.id);
  if (expanded) return 20 + (Number(expanded[1]) - 1) * 5 + Number(expanded[2]) - 1;
  return Number.MAX_SAFE_INTEGER;
}

function compareInvitationTemplates(left, right) {
  const leftPriority = INVITATION_TEMPLATE_PRIORITY.indexOf(left.id);
  const rightPriority = INVITATION_TEMPLATE_PRIORITY.indexOf(right.id);
  if (leftPriority !== -1 || rightPriority !== -1) {
    if (leftPriority === -1) return 1;
    if (rightPriority === -1) return -1;
    return leftPriority - rightPriority;
  }

  const leftIndex = getInvitationDesignIndex(left);
  const rightIndex = getInvitationDesignIndex(right);
  const leftLayout = leftIndex % invitationLayoutNames.length;
  const rightLayout = rightIndex % invitationLayoutNames.length;
  const leftLayoutRank = INVITATION_LAYOUT_RANK.get(leftLayout) ?? Number.MAX_SAFE_INTEGER;
  const rightLayoutRank = INVITATION_LAYOUT_RANK.get(rightLayout) ?? Number.MAX_SAFE_INTEGER;
  if (leftLayoutRank !== rightLayoutRank) return leftLayoutRank - rightLayoutRank;

  return Math.floor(leftIndex / invitationLayoutNames.length)
    - Math.floor(rightIndex / invitationLayoutNames.length)
    || leftIndex - rightIndex
    || left.id.localeCompare(right.id);
}

export const templatesFor = (appType) => {
  const templates = TEMPLATES.filter((template) => template.appType === appType);
  if (appType === 'card') return templates.sort(compareBusinessCardTemplates);
  if (appType === 'invite') return templates.sort(compareInvitationTemplates);
  if (appType === 'resume') return rankResumeTemplates(templates);
  return templates;
};
export function createFromTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error('This template could not be found.');
  const builtElements = t.build();
  const elements = t.appType === 'card'
    ? polishCardElements(builtElements, t.width, t.height)
    : t.appType === 'resume'
      ? polishResumeElements(builtElements, t.width, t.height)
      : builtElements;
  return { id: 'd' + uid(), name: t.name, appType: t.appType, templateId: t.id, templateTier: t.tier, width: t.width, height: t.height, background: { color: t.background, uri: null }, palette: { ...t.palette }, elements, createdAt: Date.now(), updatedAt: Date.now() };
}
