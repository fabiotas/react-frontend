import { Area } from '../types';

export function getAreaPreviewImage(area: Pick<Area, 'images' | 'shareImage' | 'shareImageIndex'>): string | null {
  if (area.shareImage) {
    return area.shareImage;
  }

  if (area.images?.length) {
    return area.images[area.shareImageIndex ?? 0] || area.images[0];
  }

  return null;
}
