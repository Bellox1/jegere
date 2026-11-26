export const environment = {
  production: true,
  backendUrl: '', // Surchargé en production si nécessaire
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
