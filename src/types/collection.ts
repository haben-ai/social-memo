export interface Collection {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_COLLECTION_NAMES = [
  'AI & Engineering',
  'Career & Jobs',
  'Research',
  'Business Ideas',
  'Tutorials',
  'Inspiration',
] as const;
