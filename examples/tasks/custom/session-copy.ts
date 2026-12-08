export const sessionCopy = {
  get: async (key: string): Promise<string | null> => {
    return sessionStorage.getItem(key);
  },
  set: async (key: string, value: string): Promise<void> => {
    sessionStorage.setItem(key, value);
  },
  remove: async (key: string): Promise<void> => {
    sessionStorage.removeItem(key);
  },
  clear: async (): Promise<void> => {
    sessionStorage.clear();
  },
};
