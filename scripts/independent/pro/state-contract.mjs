export const maxStateBytes = 2_000_000;

export function validState(revision, data) {
  return Number.isSafeInteger(revision) && revision >= 0 && revision < 2_147_483_647 &&
    data?.profile && typeof data.profile === 'object' && !Array.isArray(data.profile) &&
    Array.isArray(data.inventory) && Array.isArray(data.meals);
}
