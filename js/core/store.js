// js/core/store.js
// Store global réactif avec persistance locale — EMM RD CONGO

const STORAGE_STATE_KEY = 'emm_state';
const STORAGE_PROVINCE_KEY = 'emm_active_province';

function loadInitialState() {
  let saved = {};
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) saved = JSON.parse(raw) || {};
  } catch (_) {}

  let activeProvince = saved.activeProvince || 'KASAÏ-CENTRAL';
  try {
    const prov = localStorage.getItem(STORAGE_PROVINCE_KEY);
    if (prov) activeProvince = prov;
  } catch (_) {}

  let darkMode = Boolean(saved.darkMode);
  try {
    const dm = localStorage.getItem('emm_dark_mode');
    if (dm === 'true' || dm === 'false') darkMode = dm === 'true';
  } catch (_) {}

  return {
    user: saved.user || null,
    currentRoute: saved.currentRoute || 'login',
    activeProvince,
    darkMode
  };
}

class Store {
  constructor() {
    this.state = loadInitialState();
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  setState(patch = {}) {
    this.state = { ...this.state, ...patch };
    try {
      localStorage.setItem(
        STORAGE_STATE_KEY,
        JSON.stringify({
          user: this.state.user,
          currentRoute: this.state.currentRoute,
          activeProvince: this.state.activeProvince,
          darkMode: this.state.darkMode
        })
      );
      if (this.state.activeProvince) {
        localStorage.setItem(STORAGE_PROVINCE_KEY, this.state.activeProvince);
      }
    } catch (_) {}

    this.listeners.forEach((fn) => {
      try {
        fn(this.state);
      } catch (_) {}
    });
  }

  setUser(user) {
    this.setState({ user: user || null });
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const store = new Store();
