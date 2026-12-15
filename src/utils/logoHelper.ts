import { BLUEPRINT_LIMITS, sanitizeLogoUrl } from './pbdLogic';

const PORTAL_LOGO_STORAGE_KEY = 'rapor_pbd_portal_logo_v1';
const MAX_LOGO_DIMENSION = 160;
const MAX_LOGO_CHARS = BLUEPRINT_LIMITS.logoUrl;

export function loadPortalLogo(): string {
  try {
    const raw = window.localStorage.getItem(PORTAL_LOGO_STORAGE_KEY);
    return sanitizeLogoUrl(raw);
  } catch {
    return '';
  }
}

export function savePortalLogo(logoUrl: string): string {
  const clean = sanitizeLogoUrl(logoUrl);
  try {
    if (clean) {
      window.localStorage.setItem(PORTAL_LOGO_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(PORTAL_LOGO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

/**
 * Reads a user-selected image file (PNG/JPG/WebP/SVG), resizes it cleanly to
 * <= 160x160 pixels via an off-screen canvas, and returns a compact PNG or JPEG
 * data URL safe for both Cloud Firestore storage and jsPDF embedding.
 */
export function compressLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (PNG, JPG, WebP, atau SVG).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('File gambar kosong.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar logo tidak dapat diproses.'));
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || MAX_LOGO_DIMENSION;
          const origH = img.naturalHeight || img.height || MAX_LOGO_DIMENSION;
          const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(origW, origH));
          const targetW = Math.max(1, Math.round(origW * scale));
          const targetH = Math.max(1, Math.round(origH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung pemrosesan gambar kanvas.'));
            return;
          }

          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          let dataUrl = canvas.toDataURL('image/png');
          if (dataUrl.length > MAX_LOGO_CHARS) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
            dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          }

          if (dataUrl.length > MAX_LOGO_CHARS) {
            // Shrink slightly more if still over budget
            const smallCanvas = document.createElement('canvas');
            const smallScale = Math.min(1, 112 / Math.max(origW, origH));
            smallCanvas.width = Math.max(1, Math.round(origW * smallScale));
            smallCanvas.height = Math.max(1, Math.round(origH * smallScale));
            const sCtx = smallCanvas.getContext('2d');
            if (sCtx) {
              sCtx.fillStyle = '#ffffff';
              sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
              sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
              dataUrl = smallCanvas.toDataURL('image/jpeg', 0.78);
            }
          }

          const clean = sanitizeLogoUrl(dataUrl);
          if (!clean) {
            reject(new Error('Ukuran gambar logo terlalu besar setelah dikompresi.'));
            return;
          }
          resolve(clean);
        } catch {
          reject(new Error('Gagal memproses gambar logo.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
