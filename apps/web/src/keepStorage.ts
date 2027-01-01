/**
 * Asks the browser not to clear the robots away when it runs short of space. It may refuse: gives whether it agreed,
 * or null if it has no way to be asked.
 */
export const keepStorage = async (): Promise<boolean | null> => {
  try {
    return (await navigator.storage?.persist?.()) ?? null;
  } catch {
    return false;
  }
};
