/** Headings the topic picker lists topics under, in order. */
export const TOPIC_GROUPS = ['Food and farming', 'People and community', 'Environment and economy', 'Government and technology'] as const;

export interface RecommendationTopic {
  id: string;
  group: (typeof TOPIC_GROUPS)[number];
  label: string;
  /** Used where the full label is too long. */
  short?: string;
  /**
   * Lowercase phrases; each is matched whole, never split into words. Search
   * also stems them, so avoid lone words that stem to a common one ("housing"
   * finds "House", "aging" finds "age").
   */
  terms: string[];
}

export const RECOMMENDATION_TOPICS: RecommendationTopic[] = [
  {
    id: 'food-access',
    group: 'Food and farming',
    label: 'Food Access',
    terms: ['food insecurity', 'food bank', 'food pantry', 'supplemental nutrition assistance', 'nutrition assistance', 'electronic benefits transfer', 'double up food bucks', 'hunger', 'food assistance', 'emergency food', 'free meals', 'child nutrition', 'school meal'],
  },
  {
    id: 'farmer-support',
    group: 'Food and farming',
    label: 'Farmer Support',
    terms: ['farmer', 'rancher', 'agricultural loan', 'agricultural grant', 'beginning farmer', 'agricultural workforce', 'farm labor', 'agricultural producer', 'farm employee', 'agribusiness development', 'livestock'],
  },
  {
    id: 'local-food-system',
    group: 'Food and farming',
    label: 'Local Food System Development',
    short: 'Local Food',
    terms: ['local food', 'locally grown', 'food hub', 'food processing', 'value-added', 'food self-sufficiency', 'food sustainability', 'food system', 'food production', 'local agricultural products', 'hawaii grown'],
  },
  {
    id: 'soil-ecosystem',
    group: 'Food and farming',
    label: 'Soil & Ecosystem Health',
    short: 'Soil Health',
    terms: ['soil', 'soil health', 'regenerative', 'carbon sequestration incentive', 'compost', 'pesticide', 'invasive species', 'watershed'],
  },
  {
    id: 'land-access',
    group: 'Food and farming',
    label: 'Land Access',
    terms: ['agricultural land', 'important agricultural lands', 'agricultural lease', 'agricultural park', 'land trust', 'kuleana', 'agricultural district', 'conservation easement', 'farmland'],
  },
  {
    id: 'farm-to-school',
    group: 'Food and farming',
    label: 'Farm to School',
    terms: ['farm to school', 'school meal', 'school lunch', 'school breakfast', 'school garden', 'school cafeteria', 'child nutrition'],
  },
  {
    id: 'aquaponics-fishpond',
    group: 'Food and farming',
    label: 'Aquaponics/Fishpond',
    short: 'Fishponds',
    terms: ['aquaponics', 'aquaculture', 'fishpond', 'loko iʻa', "loko i'a", 'fisheries', 'limu', 'mariculture'],
  },
  {
    id: 'emergency-preparedness',
    group: 'Food and farming',
    label: 'Emergency Preparedness',
    short: 'Emergency Prep',
    terms: ['emergency preparedness', 'disaster preparedness', 'food security', 'food shortage', 'food supply', 'food stockpile', 'disaster recovery'],
  },
  {
    id: 'water',
    group: 'Food and farming',
    label: 'Water',
    terms: ['water resource', 'irrigation', 'water rights', 'aquifer', 'groundwater', 'water quality', 'water conservation', 'drinking water', 'water use', 'water supply', 'ditch'],
  },
  {
    id: 'health',
    group: 'People and community',
    label: 'Health',
    terms: ['health care', 'public health', 'mental health', 'hospital', 'medicaid', 'health insurance', 'relating to health'],
  },
  {
    id: 'housing',
    group: 'People and community',
    label: 'Housing',
    terms: ['affordable housing', 'public housing', 'housing development', 'relating to housing', 'homeless', 'landlord', 'homeowner'],
  },
  {
    id: 'education',
    group: 'People and community',
    label: 'Education',
    terms: ['education', 'public school', 'charter school', 'teacher', 'university of hawaii', 'student'],
  },
  {
    id: 'children-families',
    group: 'People and community',
    label: 'Children & Families',
    terms: ['child care', 'early learning', 'preschool', 'foster care', 'child welfare', 'domestic violence', 'keiki'],
  },
  {
    id: 'kupuna-care',
    group: 'People and community',
    label: 'Kūpuna Care',
    terms: ['kupuna', 'kūpuna', 'elder', 'long-term care', 'caregiver', 'office on aging'],
  },
  {
    id: 'native-hawaiian',
    group: 'People and community',
    label: 'Native Hawaiian Affairs',
    short: 'Native Hawaiian',
    terms: ['native hawaiian', 'office of hawaiian affairs', 'hawaiian home lands', 'hawaiian language', 'iwi kupuna', 'public land trust'],
  },
  {
    id: 'jobs-labor',
    group: 'People and community',
    label: 'Jobs & Labor',
    terms: ['minimum wage', 'employment', 'collective bargaining', "workers' compensation", 'unemployment', 'family leave'],
  },
  {
    id: 'public-safety',
    group: 'People and community',
    label: 'Public Safety',
    terms: ['public safety', 'firearm', 'law enforcement', 'police', 'crime', 'wildfire'],
  },
  {
    id: 'cannabis',
    group: 'People and community',
    label: 'Cannabis',
    terms: ['cannabis', 'marijuana', 'hemp'],
  },
  {
    id: 'climate-environment',
    group: 'Environment and economy',
    label: 'Climate & Environment',
    terms: ['climate change', 'sea level rise', 'shoreline', 'environmental protection', 'endangered species', 'natural resources'],
  },
  {
    id: 'energy',
    group: 'Environment and economy',
    label: 'Energy',
    terms: ['renewable energy', 'electric utility', 'solar', 'geothermal', 'public utilities commission', 'energy efficiency'],
  },
  {
    id: 'economy',
    group: 'Environment and economy',
    label: 'Economy',
    terms: ['economic development', 'small business', 'economic diversification', 'entrepreneur', 'business registration', 'relating to economic'],
  },
  {
    id: 'taxes',
    group: 'Environment and economy',
    label: 'Taxes',
    terms: ['taxation', 'income tax', 'general excise tax', 'tax credit', 'property tax'],
  },
  {
    id: 'tourism',
    group: 'Environment and economy',
    label: 'Tourism',
    terms: ['tourism', 'visitor industry', 'transient accommodations', 'hotel', 'short-term rental', 'vacation rental'],
  },
  {
    id: 'transportation',
    group: 'Environment and economy',
    label: 'Transportation',
    terms: ['transportation', 'highway', 'traffic', 'motor vehicle', 'harbors', 'airport'],
  },
  {
    id: 'constitution',
    group: 'Government and technology',
    label: 'Constitution',
    terms: ['constitutional amendment', 'amendment to the constitution', 'amendments to the constitution', 'state constitution', 'constitutional convention'],
  },
  {
    id: 'elections',
    group: 'Government and technology',
    label: 'Elections & Voting',
    terms: ['office of elections', 'elections commission', 'relating to election', 'voter', 'voting by mail', 'ballot', 'campaign spending', 'campaign finance'],
  },
  {
    id: 'courts-justice',
    group: 'Government and technology',
    label: 'Courts & Justice',
    terms: ['judiciary', 'judicial', 'penal code', 'criminal', 'probation', 'incarcerat'],
  },
  {
    id: 'government-ethics',
    group: 'Government and technology',
    label: 'Government Ethics',
    terms: ['ethics', 'lobbyist', 'public records', 'sunshine law', 'open government'],
  },
  {
    id: 'artificial-intelligence',
    group: 'Government and technology',
    label: 'Artificial Intelligence',
    terms: ['artificial intelligence', 'ai', 'machine learning', 'algorithm', 'deepfake', 'synthetic media'],
  },
  {
    id: 'technology-privacy',
    group: 'Government and technology',
    label: 'Technology & Privacy',
    terms: ['cybersecurity', 'broadband', 'data privacy', 'consumer data', 'personal information', 'social media'],
  },
];

export const MAX_KEYWORDS = 10;
export const MIN_KEYWORD_LENGTH = 2;
export const MAX_KEYWORD_LENGTH = 40;

/** Sanitize untrusted interests: known topic ids only, trimmed/lowercased/deduped/capped keywords. */
export function normalizeInterests(input: { topics?: unknown; keywords?: unknown }): {
  topics: string[];
  keywords: string[];
} {
  const known = new Set(RECOMMENDATION_TOPICS.map((t) => t.id));
  const topics = Array.isArray(input.topics)
    ? [...new Set(input.topics.filter((t): t is string => typeof t === 'string' && known.has(t)))]
    : [];

  const keywords: string[] = [];
  if (Array.isArray(input.keywords)) {
    for (const raw of input.keywords) {
      if (typeof raw !== 'string') continue;
      const kw = raw.trim().toLowerCase();
      if (kw.length < MIN_KEYWORD_LENGTH || kw.length > MAX_KEYWORD_LENGTH) continue;
      if (keywords.includes(kw)) continue;
      keywords.push(kw);
      if (keywords.length >= MAX_KEYWORDS) break;
    }
  }
  return { topics, keywords };
}

export interface InterestTerm {
  /** Topic label, or the keyword itself for custom keywords. */
  label: string;
  term: string;
}

/** Expand stored interests into match terms; topic ids no longer in the catalog are ignored. */
export function buildInterestTerms(topics: string[], keywords: string[]): InterestTerm[] {
  const result: InterestTerm[] = [];
  for (const topic of RECOMMENDATION_TOPICS) {
    if (!topics.includes(topic.id)) continue;
    for (const term of topic.terms) result.push({ label: topic.label, term });
  }
  for (const kw of keywords) result.push({ label: kw, term: kw });
  return result;
}

/** Terms shorter than this must match a whole word ("ai" must not hit "maintain"). */
export const SHORT_TERM_LENGTH = 4;

/**
 * Postgres case-insensitive regex (`~*`) for a term: anchored to the start of a
 * word (`\m`) so "farm" still catches "farmer"/"farmland" where the stemmer
 * disagrees, and closed at the end of a word (`\M`) for short terms, which would
 * otherwise match inside unrelated words. Regex metacharacters are escaped.
 */
export function wordMatchPattern(term: string): string {
  const escaped = term.replace(/[\\.^$*+?()[\]{}|]/g, '\\$&');
  return `\\m${escaped}${term.length < SHORT_TERM_LENGTH ? '\\M' : ''}`;
}

/** One pattern that matches when any of the terms does. */
export function anyWordMatchPattern(terms: string[]): string {
  return `(${terms.map(wordMatchPattern).join('|')})`;
}

/**
 * One entry per topic or keyword with all of its terms, so SQL tests each bill
 * once per interest instead of once per term.
 */
export function groupTermsByLabel(terms: InterestTerm[]): Array<{ label: string; terms: string[] }> {
  const byLabel = new Map<string, string[]>();
  for (const { term, label } of terms) {
    const list = byLabel.get(label);
    if (!list) byLabel.set(label, [term]);
    else if (!list.includes(term)) list.push(term);
  }
  return Array.from(byLabel, ([label, terms]) => ({ label, terms }));
}
