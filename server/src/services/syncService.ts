/**
 * Extracts task IDs from a commit message or text.
 * If a workspace prefix is provided (e.g. 'PROJ'), only 'PROJ-\d+' patterns match.
 * Without a prefix, falls back to any 'UPPERCASE-digit' pattern.
 */
export const extractTaskIds = (message: string, prefix?: string): string[] => {
  if (!message) return [];
  const pattern = prefix ? `${prefix}-\\d+` : '[A-Z]+-\\d+';
  const regex = new RegExp(pattern, 'g');
  const matches = message.match(regex);
  return matches ? Array.from(new Set(matches)) : [];
};
