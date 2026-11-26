export const environment = {
  production: false,
  backendUrl: '', // Renseigné si besoin depuis le .env ou configuré dynamiquement
  get defaultPythonApiUrl(): string {
    if (this.backendUrl) {
      return this.backendUrl;
    }
    if (typeof window !== 'undefined' && window.location) {
      return `${window.location.protocol}//${window.location.hostname}:8001`;
    }
    return '';
  }
};
