/**
 * F-1: the fixed interest list students choose from.
 * Based on the team list plus survey signals (outdoor clubs, study abroad, campus events,
 * commuter and transfer students). Extend after the incoming-student survey.
 */
export interface Interest { id: string; label: string; kind: "academic" | "personal" }

export const INTERESTS: Interest[] = [
  // Academic
  { id: "computer-science", label: "Computer Science", kind: "academic" },
  { id: "engineering", label: "Engineering", kind: "academic" },
  { id: "business", label: "Business", kind: "academic" },
  { id: "biology", label: "Biology & Life Sciences", kind: "academic" },
  { id: "nursing-health", label: "Nursing & Health", kind: "academic" },
  { id: "psychology", label: "Psychology", kind: "academic" },
  { id: "art-design", label: "Art & Design", kind: "academic" },
  { id: "journalism-media", label: "Journalism & Media", kind: "academic" },
  { id: "kinesiology", label: "Kinesiology", kind: "academic" },
  { id: "undecided", label: "Exploring Majors", kind: "academic" },
  { id: "study-groups", label: "Study Groups", kind: "academic" },
  { id: "research", label: "Undergraduate Research", kind: "academic" },
  { id: "career-internships", label: "Careers & Internships", kind: "academic" },
  { id: "study-abroad", label: "Study Abroad", kind: "academic" },
  // Personal
  { id: "gaming", label: "Gaming", kind: "personal" },
  { id: "fitness", label: "Fitness & Gym", kind: "personal" },
  { id: "intramural-sports", label: "Intramural Sports", kind: "personal" },
  { id: "music", label: "Music", kind: "personal" },
  { id: "photography", label: "Photography", kind: "personal" },
  { id: "hiking-outdoors", label: "Outdoors & Hiking", kind: "personal" },
  { id: "campus-events", label: "Campus & Food Events", kind: "personal" },
  { id: "cooking", label: "Cooking & Food", kind: "personal" },
  { id: "volunteering", label: "Volunteering", kind: "personal" },
  { id: "cultural-clubs", label: "Cultural Clubs", kind: "personal" },
  { id: "faith-spirituality", label: "Faith & Spirituality", kind: "personal" },
  { id: "entrepreneurship", label: "Entrepreneurship", kind: "personal" },
  { id: "anime-comics", label: "Anime & Comics", kind: "personal" },
  { id: "commuter-life", label: "Commuter Life", kind: "personal" },
  { id: "transfer-community", label: "Transfer Community", kind: "personal" },
  { id: "first-gen", label: "First-Generation Students", kind: "personal" },
];

export const INTEREST_IDS = new Set(INTERESTS.map((i) => i.id));
export const interestLabel = (id: string) => INTERESTS.find((i) => i.id === id)?.label ?? id;

/**
 * F-3/F-7: resource categories, from the team's SJSU resource overview
 * plus Clubs & Organizations, the top request in the survey.
 */
export const CATEGORIES = [
  "Academic Resources",
  "Student Services",
  "Campus Facilities",
  "Clubs & Organizations",
  "Navigational Tools",
] as const;
