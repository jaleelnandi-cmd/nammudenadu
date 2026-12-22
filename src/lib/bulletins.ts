export type BulletinKind = "notice-board" | "education-news" | "job-vacancy";

export interface BulletinSubSection {
  slug: string;
  titleMl: string;
  subtitleEn: string;
}

export interface BulletinSectionMeta {
  slug: BulletinKind;
  titleMl: string;
  subtitleEn: string;
  adminOnly: true;
  subSections: BulletinSubSection[];
}

export const DEFAULT_BULLETIN_SECTIONS: BulletinSectionMeta[] = [
  {
    slug: "notice-board",
    titleMl: "നോട്ടീസ് ബോർഡ്",
    subtitleEn: "Notice Board",
    adminOnly: true,
    subSections: [
      { slug: "festivals-events", titleMl: "ഉത്സവം / പ്രോഗ്രാം", subtitleEn: "Events & Festivals" },
      { slug: "offers", titleMl: "ഓഫറുകൾ", subtitleEn: "Offers" },
      { slug: "general-notices", titleMl: "പൊതു അറിയിപ്പുകൾ", subtitleEn: "General Notices" },
    ],
  },
  {
    slug: "education-news",
    titleMl: "എഡ്യൂക്കേഷൻ ന്യൂസ്",
    subtitleEn: "Education News",
    adminOnly: true,
    subSections: [
      { slug: "school-admission", titleMl: "സ്കൂൾ അഡ്മിഷൻ", subtitleEn: "School Admission" },
      { slug: "college-admission", titleMl: "കോളേജ് അഡ്മിഷൻ", subtitleEn: "College Admission" },
      { slug: "exams-results", titleMl: "പരീക്ഷ / റിസൾട്ട്", subtitleEn: "Exams & Results" },
    ],
  },
  {
    slug: "job-vacancy",
    titleMl: "ജോബ് വേക്കൻസി",
    subtitleEn: "Job Vacancy",
    adminOnly: true,
    subSections: [
      { slug: "govt-jobs", titleMl: "ഗവൺമെന്റ് ജോബ്", subtitleEn: "Government Jobs" },
      { slug: "private-jobs", titleMl: "പ്രൈവറ്റ് ജോബ്", subtitleEn: "Private Jobs" },
      { slug: "psc-notifications", titleMl: "PSC / അറിയിപ്പുകൾ", subtitleEn: "PSC & Alerts" },
    ],
  },
];

export interface BulletinItem {
  id: string;
  section: BulletinKind;
  subSectionSlug?: string;
  title: string;
  imageUrl?: string;
  externalUrl?: string;
  createdAt: string;
}