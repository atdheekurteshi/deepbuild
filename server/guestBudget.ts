import type { RefreshLimits } from "./refreshBudget";

type Reserve = (uid: string, limits: RefreshLimits) => Promise<boolean>;

/**
 * Anyone can open a new guest session to get fresh personal limits, so guests together
 * may use at most half of each daily total. The other half stays free for signed-in users.
 */
export const reserveWithGuestShare = (
  isGuest: (uid: string) => Promise<boolean>, guestPool: Reserve, everyone: Reserve,
): Reserve => async (uid, limits) => {
  if (await isGuest(uid) && !await guestPool(uid, { ...limits, global: Math.ceil(limits.global / 2) })) return false;
  return everyone(uid, limits);
};
