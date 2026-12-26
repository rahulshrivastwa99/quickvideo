// The web version is only a preview for testing, so it forgets the sign-in when the tab closes.
export const vault = {
  get: async (k) => sessionStorage.getItem(k),
  set: async (k, v) => sessionStorage.setItem(k, v),
  remove: async (k) => sessionStorage.removeItem(k),
};
