import type { SeedMovieInput } from "./curated-movies.js";

const ADJECTIVES = [
  "Silent",
  "Crimson",
  "Midnight",
  "Broken",
  "Golden",
  "Velvet",
  "Hidden",
  "Distant",
  "Electric",
  "Shadow",
  "Endless",
  "Last",
  "First",
  "Lost",
  "Wild",
  "Glass",
  "Iron",
  "Silver",
  "Emerald",
  "Obsidian",
  "Bright",
  "Cold",
  "Hollow",
  "Neon",
  "Fading",
  "Rising",
  "Parallel",
  "Fragile",
  "Solar",
  "Lunar",
  "Arctic",
  "Coastal",
  "Desert",
  "Urban",
  "Autumn",
  "Winter",
  "Summer",
  "Spring",
  "Sacred",
  "Forgotten",
  "Secret",
  "Infinite",
  "Pacific",
  "Northern",
  "Southern",
  "Eastern",
  "Western",
  "Velvet",
  "Amber",
  "Scarlet",
] as const;

const NOUNS = [
  "Horizon",
  "Echo",
  "Harbor",
  "Bridge",
  "Signal",
  "Mirage",
  "Voyage",
  "Chronicle",
  "Fortress",
  "Labyrinth",
  "Symphony",
  "Requiem",
  "Compass",
  "Pendulum",
  "Archive",
  "Protocol",
  "Frontier",
  "Cascade",
  "Sanctuary",
  "Kingdom",
  "Meridian",
  "Reckoning",
  "Odyssey",
  "Covenant",
  "Canvas",
  "Tempest",
  "Beacon",
  "Solstice",
  "Equinox",
  "Passage",
  "District",
  "Station",
  "Train",
  "Tower",
  "Island",
  "Valley",
  "Canyon",
  "Summit",
  "Observatory",
  "Theater",
  "Portrait",
  "Promise",
  "Verdict",
  "Alibi",
  "Cipher",
  "Legend",
  "Phantom",
  "Wanderer",
  "Detective",
  "Architect",
] as const;

const PLACES = [
  "Lisbon",
  "Kyoto",
  "Vienna",
  "Tangier",
  "Oslo",
  "Prague",
  "Havana",
  "Reykjavik",
  "Seville",
  "Montreal",
  "Marrakesh",
  "Buenos Aires",
  "Istanbul",
  "Chicago",
  "Boston",
  "Seattle",
  "San Francisco",
  "New Orleans",
  "Venice",
  "Florence",
  "Zurich",
  "Dublin",
  "Edinburgh",
  "Athens",
  "Cairo",
  "Mumbai",
  "Seoul",
  "Taipei",
  "Melbourne",
  "Vancouver",
] as const;

const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Sport",
  "Thriller",
  "War",
  "Western",
] as const;

const STUDIOS = [
  "Warner Bros. Pictures",
  "Universal Pictures",
  "Paramount Pictures",
  "Columbia Pictures",
  "Walt Disney Pictures",
  "20th Century Studios",
  "Sony Pictures",
  "A24",
  "Focus Features",
  "Searchlight Pictures",
  "Lionsgate",
  "MGM",
  "New Line Cinema",
  "DreamWorks Pictures",
  "Miramax",
  "Neon",
  "Netflix",
  "Apple Original Films",
  "Pixar",
  "Studio Ghibli",
] as const;

const BOLLYWOOD_STUDIOS = [
  "Yash Raj Films",
  "Dharma Productions",
  "Red Chillies Entertainment",
  "Excel Entertainment",
  "Maddock Films",
  "T-Series",
  "Bhansali Productions",
  "Vinod Chopra Films",
] as const;

const BOLLYWOOD_DIRECTORS = [
  "Siddharth Malhotra",
  "Rohan Sippy",
  "Ananya Chatterjee",
  "Vikram Sen",
  "Meera Nair",
  "Kabir Bedi",
  "Rajeshwari Iyer",
  "Devika Kulkarni",
] as const;

const BOLLYWOOD_ACTORS = [
  "Aarav Sharma",
  "Diya Kapoor",
  "Kabir Verma",
  "Naina Chatterjee",
  "Raghav Menon",
  "Tara Deshmukh",
  "Vikramaditya Rao",
  "Ishita Sengupta",
  "Zoya Qureshi",
  "Siddharth Joshi",
  "Kavya Subramanian",
  "Arjun Malhotra",
] as const;

const BOLLYWOOD_CITIES = [
  "Mumbai",
  "Jaipur",
  "Varanasi",
  "Shimla",
  "Udaipur",
  "Kolkata",
  "Delhi",
  "Goa",
  "Amritsar",
  "Pune",
] as const;

const RATINGS = ["G", "PG", "PG-13", "R", "NC-17"] as const;

const DIRECTORS = [
  "Elena Vance",
  "Marcus Thorne",
  "Kenji Takahashi",
  "Claire Moreau",
  "Julian Mercer",
  "Sofia Alvarez",
  "Henrik Lindqvist",
  "Nadia Okafor",
  "Daniel Brooks",
  "Priya Nair",
  "Tomasz Kowalski",
  "Hannah Gallagher",
  "Mateo Silva",
  "Rachel Lin",
  "Victor Rossi",
  "Samira Haddad",
  "Owen Pritchard",
  "Mei-Ling Zhou",
  "Lucas Meyer",
  "Amara Diallo",
  "Gabriel Ortiz",
  "Freya Johansson",
  "Noah Whitaker",
  "Camille Laurent",
  "Arjun Mehta",
  "Tess McAllister",
  "David Kim",
  "Isabel Rojas",
  "Liam O'Connor",
  "Yuki Watanabe",
] as const;

const ACTORS = [
  "Clara Bennett",
  "Julian Vance",
  "Maya Patel",
  "Ethan Caldwell",
  "Nora Lindstrom",
  "Devon Brooks",
  "Sienna Morales",
  "Arthur Pendelton",
  "Tessa Holloway",
  "Caleb Foster",
  "Naomi Takahashi",
  "Simon Drake",
  "Aria Montgomery",
  "Victor Navarro",
  "Elena Rostova",
  "Malik Jenkins",
  "Lydia Hart",
  "Owen Mercer",
  "Zara Al-Mansoor",
  "Gideon Cole",
  "Maeve Gallagher",
  "Kieran Cho",
  "Daphne Laurent",
  "Rafael Mendes",
  "Iris Chen",
  "Miles Harper",
  "Simone Baptiste",
  "Jonas Berg",
  "Vera Novak",
  "Theo Sinclair",
  "Ananya Rao",
  "Declan Walsh",
  "Camila Vega",
  "Roman Volkov",
  "Phoebe Abbott",
  "Elias Thorne",
  "Hannah Kim",
  "Mateo Cruz",
  "Ruby Vance",
  "Sebastian Hale",
] as const;

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * arr.length);
  return arr[idx] as T;
}

function pickDistinct<T>(
  arr: readonly T[],
  count: number,
  rng: () => number,
): T[] {
  const chosen = new Set<T>();
  let guard = 0;
  while (chosen.size < count && guard < count * 10) {
    chosen.add(pick(arr, rng));
    guard += 1;
  }
  return Array.from(chosen);
}

/**
 * Generates a deterministic, realistic catalog of movies for benchmarking and search
 * across 10,000+ records without collisions against the curated iconic list.
 */
export function generateCatalogMovies(
  count: number,
  existingKeys: ReadonlySet<string>,
  seed = 20260906,
): SeedMovieInput[] {
  const rng = createRng(seed);
  const usedKeys = new Set<string>(existingKeys);
  const results: SeedMovieInput[] = [];

  let seq = 0;
  while (results.length < count) {
    const adj1 = ADJECTIVES[seq % ADJECTIVES.length] as string;
    const noun1 =
      NOUNS[Math.floor(seq / ADJECTIVES.length) % NOUNS.length] as string;
    const place =
      PLACES[
        Math.floor(seq / (ADJECTIVES.length * NOUNS.length)) % PLACES.length
      ] as string;
    const adj2 = ADJECTIVES[(seq * 7 + 3) % ADJECTIVES.length] as string;

    const isBollywoodEntry = seq % 5 === 4;
    const bollywoodPlace =
      BOLLYWOOD_CITIES[
        Math.floor(seq / ADJECTIVES.length) % BOLLYWOOD_CITIES.length
      ] as string;

    const pattern = seq % 5;
    let title: string;
    if (isBollywoodEntry) {
      const chapter = Math.floor(seq / (ADJECTIVES.length * 4)) + 1;
      title =
        chapter > 1
          ? `${bollywoodPlace} ${noun1} ${chapter}`
          : `${adj1} ${bollywoodPlace} ${noun1}`;
    } else if (pattern === 0) {
      title = `The ${adj1} ${noun1}`;
    } else if (pattern === 1) {
      title = `${noun1} of ${place}`;
    } else if (pattern === 2) {
      title = `${adj1} ${place} ${noun1}`;
    } else if (pattern === 3) {
      title = `${adj1} ${adj2} ${noun1}`;
    } else {
      const chapter = Math.floor(seq / (ADJECTIVES.length * 4)) + 1;
      title = `${place} ${noun1}: Part ${chapter}`;
    }

    const releaseYear = 1950 + ((seq * 13 + Math.floor(rng() * 11)) % 77);
    const dedupeKey = `${title.toLowerCase()}::${releaseYear}`;
    seq += 1;

    if (usedKeys.has(dedupeKey)) {
      continue;
    }
    usedKeys.add(dedupeKey);

    const genreCount = 1 + Math.floor(rng() * 3);
    const genres = pickDistinct(GENRES, genreCount, rng);

    const ratingRoll = rng();
    let contentRating: string;
    if (ratingRoll < 0.08) contentRating = RATINGS[0];
    else if (ratingRoll < 0.28) contentRating = RATINGS[1];
    else if (ratingRoll < 0.65) contentRating = RATINGS[2];
    else if (ratingRoll < 0.97) contentRating = RATINGS[3];
    else contentRating = RATINGS[4];

    const criticsScore = Number((4.1 + rng() * 4.7).toFixed(1));
    const boxOfficeMillions = Math.round(2 + Math.pow(rng(), 2.2) * 620);
    const boxOffice = boxOfficeMillions * 1_000_000;
    const runtimeMinutes = 82 + Math.floor(rng() * 88);
    const popularity = 15 + Math.floor(rng() * 280);

    results.push({
      title,
      industry: isBollywoodEntry ? "Bollywood" : "Hollywood",
      genres,
      releaseYear,
      boxOffice,
      contentRating,
      criticsScore,
      studio: isBollywoodEntry
        ? pick(BOLLYWOOD_STUDIOS, rng)
        : pick(STUDIOS, rng),
      topCast: isBollywoodEntry
        ? pickDistinct(BOLLYWOOD_ACTORS, 3, rng)
        : pickDistinct(ACTORS, 3, rng),
      director: isBollywoodEntry
        ? pick(BOLLYWOOD_DIRECTORS, rng)
        : pick(DIRECTORS, rng),
      runtimeMinutes,
      popularity,
    });
  }

  return results;
}
