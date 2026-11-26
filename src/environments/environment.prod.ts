export const environment = {
  production: true,
  backendUrl: '', // URL publique du backend (ex: https://jegere-backend.onrender.com)
  get defaultPythonApiUrl(): string {
    if (this.backendUrl) {
      return this.backendUrl;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = localStorage.getItem('fp_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.python_api_url) {
            return parsed.python_api_url;
          }
        }
      } catch {}
    }
    if (typeof window !== 'undefined' && window.location) {
      if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return `${window.location.protocol}//${window.location.hostname}:8001`;
      }
    }
    return '';
  }
};
