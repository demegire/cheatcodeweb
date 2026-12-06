// Task "genres" for the wrapped story. Tasks are classified offline (see
// scripts/wrapped/README.md) into one of these keys; the labels are the joke.

export type GenreKey =
  | 'gym'
  | 'health'
  | 'chores'
  | 'kitchen'
  | 'money'
  | 'work'
  | 'career'
  | 'study'
  | 'builder'
  | 'social'
  | 'travel'
  | 'family'
  | 'selfcare'
  | 'errands'
  | 'mystery';

export interface Genre {
  label: string;
  emoji: string;
  color: string;
}

export const GENRES: Record<GenreKey, Genre> = {
  gym: { label: 'Gym Pop', emoji: '🏋️', color: '#bef264' },
  health: { label: "Doctor's Orders Blues", emoji: '🩺', color: '#67e8f9' },
  chores: { label: 'Chore Core', emoji: '🧺', color: '#fda4af' },
  kitchen: { label: 'Kitchen Jazz', emoji: '🍳', color: '#fdba74' },
  money: { label: 'Finance Wave', emoji: '💸', color: '#86efac' },
  work: { label: 'Corporate Ambient', emoji: '💼', color: '#a5b4fc' },
  career: { label: 'Hustle Hip-Hop', emoji: '📈', color: '#fde047' },
  study: { label: 'Study Lo-fi', emoji: '📚', color: '#c4b5fd' },
  builder: { label: 'Builder Techno', emoji: '🛠️', color: '#5eead4' },
  social: { label: 'Party Rock', emoji: '🪩', color: '#f0abfc' },
  travel: { label: 'Jet-set Indie', emoji: '✈️', color: '#7dd3fc' },
  family: { label: 'Family Folk', emoji: '📞', color: '#fcd34d' },
  selfcare: { label: 'Self-care Soul', emoji: '💅', color: '#f9a8d4' },
  errands: { label: 'Errand Punk', emoji: '📦', color: '#fca5a5' },
  mystery: { label: 'Mystery Noise', emoji: '❓', color: '#d4d4d8' },
};

export const isGenreKey = (k: string): k is GenreKey => k in GENRES;
