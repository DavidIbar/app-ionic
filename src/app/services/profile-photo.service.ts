import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const PROFILE_PHOTO_KEY = 'profile_photo';

@Injectable({ providedIn: 'root' })
export class ProfilePhotoService {
  private keyForUser(userId: number): string {
    return `${PROFILE_PHOTO_KEY}_${userId}`;
  }

  async get(userId: number): Promise<string | null> {
    const { value } = await Preferences.get({ key: this.keyForUser(userId) });
    return value;
  }

  async save(userId: number, dataUrl: string): Promise<void> {
    await Preferences.set({
      key: this.keyForUser(userId),
      value: dataUrl,
    });
  }
}
