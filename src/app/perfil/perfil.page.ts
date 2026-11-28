import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { App, type RestoredListenerEvent } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { addIcons } from 'ionicons';
import { cameraOutline, closeOutline, informationCircleOutline, saveOutline } from 'ionicons/icons';
import exifr from 'exifr';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ProfilePhotoService } from '../services/profile-photo.service';

@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss'],
  imports: [
    FormsModule,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonModal,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
})
export class PerfilPage implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly photoService = inject(ProfilePhotoService);
  private readonly router = inject(Router);

  public name = '';
  public email = '';
  public role = '';
  public profilePhoto: string | null = null;
  public isSaving = false;
  public isChangingPhoto = false;
  public isReadingMetadata = false;
  public isMetadataModalOpen = false;
  public metadataSections: MetadataSection[] = [];
  public errorMessage = '';
  public message = '';
  private originalName = '';
  private originalEmail = '';
  private cameraRestoreListener?: PluginListenerHandle;

  constructor() {
    addIcons({ cameraOutline, closeOutline, informationCircleOutline, saveOutline });
  }

  async viewMetadata(): Promise<void> {
    if (!this.profilePhoto || this.isReadingMetadata) return;

    this.errorMessage = '';
    this.isReadingMetadata = true;
    try {
      const response = await fetch(this.profilePhoto);
      if (!response.ok) {
        throw new Error('No se pudo leer la fotografía local.');
      }

      const metadata = await exifr.parse(await response.blob());
      this.metadataSections = this.buildMetadataSections(metadata);
      this.isMetadataModalOpen = true;
    } catch {
      this.errorMessage = 'No se pudo analizar la metadata de la fotografía.';
    } finally {
      this.isReadingMetadata = false;
    }
  }

  closeMetadata(): void {
    this.isMetadataModalOpen = false;
  }

  async ngOnInit(): Promise<void> {
    this.cameraRestoreListener = await App.addListener(
      'appRestoredResult',
      (event) => void this.handleRestoredPhoto(event),
    );

    const user = this.authService.currentUser() ?? await this.authService.restoreSession();
    if (!user) {
      this.errorMessage = 'No se pudo cargar la sesión del usuario.';
      return;
    }

    this.setFormValues(user.name, user.email, user.role);
    try {
      this.profilePhoto = await this.photoService.get(user.id);
    } catch {
      this.errorMessage = 'No se pudo cargar la foto de perfil guardada en el dispositivo.';
    }
  }

  async changePhoto(): Promise<void> {
    const user = this.authService.currentUser();
    if (!user || this.isChangingPhoto) return;

    this.errorMessage = '';
    this.message = '';
    this.isChangingPhoto = true;
    try {
      const photo = await Camera.getPhoto({
        quality: 85,
        width: 512,
        height: 512,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Prompt,
      });
      if (!photo.dataUrl) {
        this.errorMessage = 'No se pudo obtener la fotografía seleccionada.';
        return;
      }

      await this.savePhoto(user.id, photo.dataUrl);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'message' in error
        ? String(error.message)
        : '';
      if (/cancel|canceled|cancelled/i.test(code)) {
        this.message = 'Selección de fotografía cancelada.';
      } else {
        this.errorMessage = 'No se pudo acceder o guardar la fotografía. Revisa los permisos del dispositivo.';
      }

    } finally {
      this.isChangingPhoto = false;
    }
  }

  async ngOnDestroy(): Promise<void> {
    await this.cameraRestoreListener?.remove();
  }

  private async handleRestoredPhoto(event: RestoredListenerEvent): Promise<void> {
    if (event.pluginId !== 'Camera' || event.methodName !== 'getPhoto') return;

    const data = event.data as { dataUrl?: unknown } | undefined;
    const dataUrl = typeof data?.dataUrl === 'string' ? data.dataUrl : null;
    const user = this.authService.currentUser() ?? await this.authService.restoreSession();
    if (!user || !dataUrl) {
      this.errorMessage = 'No se pudo recuperar la fotografía después de abrir la cámara.';
      return;
    }

    try {
      await this.savePhoto(user.id, dataUrl);
    } catch {
      this.errorMessage = 'No se pudo guardar la fotografía recuperada.';
    }
  }

  private async savePhoto(userId: number, dataUrl: string): Promise<void> {
    await this.photoService.save(userId, dataUrl);
    this.profilePhoto = dataUrl;
    this.message = 'Foto guardada en este dispositivo.';
  }

  async saveChanges(): Promise<void> {
    if (this.isSaving) return;

    this.errorMessage = '';
    this.message = '';
    if (!this.name.trim() || !this.email.trim()) {
      this.errorMessage = 'Nombre y correo son obligatorios.';
      return;
    }

    this.isSaving = true;
    try {
      await this.authService.updateProfile(this.name, this.email);
      this.setFormValues(this.name.trim(), this.email.trim().toLowerCase(), this.role);
      this.message = 'Cambios guardados correctamente.';
    } catch (error) {
      this.errorMessage = error instanceof Error
        ? error.message
        : 'No se pudieron actualizar los datos del usuario.';
    } finally {
      this.isSaving = false;
    }
  }

  cancel(): void {
    this.name = this.originalName;
    this.email = this.originalEmail;
    void this.router.navigateByUrl('/tabs/tab1');
  }

  private setFormValues(name: string, email: string, role: string): void {
    this.name = name;
    this.email = email;
    this.role = role;
    this.originalName = name;
    this.originalEmail = email;
  }

  private buildMetadataSections(metadata: Record<string, unknown> | null): MetadataSection[] {
    if (!metadata) return [];

    const camera = this.createMetadataItems(metadata, [
      ['Make', 'Fabricante'],
      ['Model', 'Modelo'],
      ['DateTimeOriginal', 'Fecha y hora de captura'],
      ['Orientation', 'Orientación'],
    ]);
    const settings = this.createMetadataItems(metadata, [
      ['ISO', 'ISO'],
      ['FNumber', 'Apertura'],
      ['ExposureTime', 'Velocidad de obturación'],
      ['FocalLength', 'Distancia focal'],
      ['Flash', 'Flash'],
    ]);
    const image = this.createMetadataItems(metadata, [
      ['ImageWidth', 'Ancho'],
      ['ImageHeight', 'Alto'],
      ['PixelXDimension', 'Ancho'],
      ['PixelYDimension', 'Alto'],
      ['XResolution', 'Resolución horizontal'],
      ['YResolution', 'Resolución vertical'],
    ]);
    const gps = this.createMetadataItems(metadata, [
      ['GPSLatitude', 'Latitud'],
      ['GPSLongitude', 'Longitud'],
    ]);

    return [
      { title: 'Información de la cámara', items: camera },
      { title: 'Configuración de la cámara', items: settings },
      { title: 'Información de la imagen', items: this.removeDuplicateLabels(image) },
      ...(gps.length ? [{ title: 'Ubicación', items: gps }] : []),
    ].filter((section) => section.items.length);
  }

  private createMetadataItems(
    metadata: Record<string, unknown>,
    fields: [string, string][],
  ): MetadataItem[] {
    return fields
      .map(([key, label]) => {
        const value = metadata[key];
        return value === undefined || value === null || value === ''
          ? null
          : { label, value: this.formatMetadataValue(value) };
      })
      .filter((item): item is MetadataItem => item !== null);
  }

  private removeDuplicateLabels(items: MetadataItem[]): MetadataItem[] {
    const labels = new Set<string>();
    return items.filter((item) => {
      if (labels.has(item.label)) return false;
      labels.add(item.label);
      return true;
    });
  }

  private formatMetadataValue(value: unknown): string {
    if (value instanceof Date) return value.toLocaleString();
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }
}

interface MetadataItem {
  label: string;
  value: string;
}

interface MetadataSection {
  title: string;
  items: MetadataItem[];
}
