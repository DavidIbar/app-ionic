import {
  Component,
  OnInit,
  inject,
} from '@angular/core';

import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonIcon,
  IonModal,
  IonButtons,
} from '@ionic/angular';

import { CommonModule } from '@angular/common';

import {
  FormsModule,
} from '@angular/forms';

import {
  addIcons,
} from 'ionicons';

import {
  logOutOutline,
  personCircleOutline,
  closeOutline,
  createOutline,
  sparklesOutline,
} from 'ionicons/icons';

import {
  Router,
} from '@angular/router';

import {
  AuthService,
} from '../services/auth.service';

import { Checkin, WellnessService } from '../services/wellness.service';
import { ApiStatusComponent } from '../components/api-status/api-status.component';
import { NetworkStatusComponent } from '../components/network-status/network-status.component';

@Component({
  selector: 'app-tab1',
  templateUrl: 'tab1.page.html',
  styleUrls: ['tab1.page.scss'],

  imports: [
    CommonModule,
    FormsModule,

    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonModal,
    IonButtons,
    ApiStatusComponent,
    NetworkStatusComponent,
  ],
})
export class Tab1Page implements OnInit {

  public authService = inject(AuthService);

  private readonly router =
    inject(Router);

  private readonly wellnessService = inject(WellnessService);

  /*
  |--------------------------------------------------------------------------
  | FORMULARIO
  |--------------------------------------------------------------------------
  */

  public survey: Checkin = {
    user_id: 0,
    name: '',
    email: '',
    age: null,
    role: '',
    energy: 'medium',
    slept_well: false,
    mood: 3,
    stress_level: 3,
    movement_minutes: 0,
    focus_level: 3,
    note: '',
    study_performance: null,
  };

  /*
  |--------------------------------------------------------------------------
  | ESTADO
  |--------------------------------------------------------------------------
  */

  public isSubmitting = false;
  public isDeletingId: number | null = null;
  public hasTodayCheckin = false;

  public surveys: Checkin[] = [];

  public editingId: number | null = null;
  public isProfileEditorOpen = false;
  public profileName = '';
  public profileEmail = '';

  /*
  |--------------------------------------------------------------------------
  | MODAL
  |--------------------------------------------------------------------------
  */

  public isModalOpen = false;

  public modalTitle = '';

  public modalMessage = '';

  public modalType: 'success' | 'error' = 'success';

  /*
  |--------------------------------------------------------------------------
  | CONSTRUCTOR
  |--------------------------------------------------------------------------
  */

  constructor() {

    addIcons({
      logOutOutline,
      personCircleOutline,
      closeOutline,
      createOutline,
      sparklesOutline,
    });
  }

  /*
  |--------------------------------------------------------------------------
  | INIT
  |--------------------------------------------------------------------------
  */

  async ngOnInit(): Promise<void> {

    if (!this.authService.currentUser()) {

      await this.authService.restoreSession();
    }

    const user = this.authService.currentUser();

    if (user) {
      this.survey.user_id = user.id;
      this.survey.name = user.name;
      this.survey.email = user.email;
      this.profileName = user.name;
      this.profileEmail = user.email;
    }

    this.wellnessService.networkService.onReconnect(async () => {
      await this.loadSurveys();
    });

    await this.loadSurveys();
  }

  editProfile(): void {
    const user = this.authService.currentUser();
    if (!user) return;
    this.profileName = user.name;
    this.profileEmail = user.email;
    this.isProfileEditorOpen = true;
  }

  closeProfileEditor(): void {
    this.isProfileEditorOpen = false;
  }

  async saveProfile(): Promise<void> {
    try {
      const user = await this.authService.updateProfile(this.profileName, this.profileEmail);
      this.survey.name = user.name;
      this.survey.email = user.email;
      this.isProfileEditorOpen = false;
      this.showSuccess('Perfil actualizado', 'Tus datos se guardaron en este dispositivo.');
    } catch (error) {
      this.showError('No se pudo actualizar', this.getErrorMessage(error));
    }
  }

  /*
  |--------------------------------------------------------------------------
  | ENVIAR FORMULARIO
  |--------------------------------------------------------------------------
  */

  async submitSurvey(): Promise<void> {

    if (this.isSubmitting) {
      return;
    }

    this.isSubmitting = true;

    try {
      if (this.editingId !== null) {
        const updatedCheckin = await this.wellnessService.updateCheckin({ ...this.survey, id: this.editingId });
        this.surveys = this.surveys.map((survey) => survey.id === this.editingId ? updatedCheckin : survey);
        if (updatedCheckin._synced === false) {
          this.showSuccess(
            'Actualizado en caché local',
            'Sin conexión al servidor: tus cambios se guardaron en el dispositivo y se sincronizarán al recuperar la red.'
          );
        } else {
          this.showSuccess('Encuesta actualizada', 'Los cambios se guardaron y sincronizaron correctamente.');
        }
        this.cancelEdit();
        await this.loadSurveys();
        return;
      }

      const id = await this.wellnessService.createCheckin(this.survey);
      const savedSurvey = await this.wellnessService.getCheckinById(id);
      if (savedSurvey) {
        this.surveys = [savedSurvey, ...this.surveys.filter((survey) => survey.id !== id)];
      }

      if (savedSurvey?._synced === false) {
        this.showSuccess(
          'Guardado en modo sin conexión',
          `No hay conexión con el servidor. Tu check-in se guardó temporalmente en el dispositivo (ID local: ${id}) y se enviará automáticamente al reconectar.`
        );
      } else {
        this.showSuccess(
          'Encuesta enviada',
          `La encuesta se guardó y sincronizó correctamente con el servidor. ID: ${id}`
        );
      }

      /*
      | Limpiar formulario
      */

      this.resetForm();

      /*
      | Recargar encuestas
      */

      void this.loadSurveys();

    } catch (error) {

      this.showError(
        'Error al guardar',
        this.getErrorMessage(error)
      );

    } finally {

      this.isSubmitting = false;
    }
  }

  editSurvey(survey: Checkin): void {
    if (survey.id === undefined) return;
    this.editingId = survey.id;
    this.survey = { ...survey };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async deleteSurvey(survey: Checkin): Promise<void> {
    if (survey.id === undefined || this.isDeletingId !== null || !window.confirm('¿Quieres eliminar este check-in?')) return;

    this.isDeletingId = survey.id;
    try {
      await this.wellnessService.deleteCheckin(survey.id);
      this.surveys = this.surveys.filter((item) => item.id !== survey.id);
      if (this.editingId === survey.id) this.cancelEdit();
      this.showSuccess('Encuesta eliminada', 'El registro se eliminó correctamente.');
    } catch (error) {
      this.showError('Error al eliminar', this.getErrorMessage(error));
    } finally {
      this.isDeletingId = null;
    }
  }

  cancelEdit(): void {
    this.editingId = null;
    this.resetForm();
  }

  /*
  |--------------------------------------------------------------------------
  | OBTENER ENCUESTAS
  |--------------------------------------------------------------------------
  */

  async loadSurveys(): Promise<void> {

    try {

      const user = this.authService.currentUser();
      if (user) {
        const localSurveys = (await this.wellnessService.getAllCheckins())
          .filter((survey) => Number(survey.user_id) === Number(user.id));
        this.surveys = localSurveys;

        try {
          const remoteSurveys = await this.wellnessService.getHistory(user.id);
          const surveysById = new Map<number, Checkin>();

          [...remoteSurveys, ...localSurveys].forEach((survey) => {
            if (survey.id !== undefined) surveysById.set(survey.id, survey);
          });
          this.surveys = Array.from(surveysById.values());
          this.updateTodayStatus();
        } catch {
          this.surveys = (await this.wellnessService.getAllCheckins())
            .filter((survey) => Number(survey.user_id) === Number(user.id));
          this.updateTodayStatus();
        }
      }

    } catch (error) {

      this.showError(
        'Error',
        this.getErrorMessage(error)
      );
    }
  }

  private updateTodayStatus(): void {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    this.hasTodayCheckin = this.surveys.some((survey) => {
      if (!survey.created_at) return false;
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(survey.created_at)) === today;
    });
  }


  /*
  |--------------------------------------------------------------------------
  | RESET FORM
  |--------------------------------------------------------------------------
  */

  resetForm(): void {

    this.survey = {
      user_id: this.authService.currentUser()?.id ?? 0,
      name: '',
      email: '',
      age: null,
      role: '',
      energy: 'medium',
      slept_well: false,
      mood: 3,
      stress_level: 3,
      movement_minutes: 0,
      focus_level: 3,
      note: '',
      study_performance: null,
    };

    const user = this.authService.currentUser();
    if (user) {
      this.survey.name = user.name;
      this.survey.email = user.email;
    }
  }

  /*
  |--------------------------------------------------------------------------
  | MODAL SUCCESS
  |--------------------------------------------------------------------------
  */

  showSuccess(
    title: string,
    message: string
  ): void {

    this.modalType = 'success';

    this.modalTitle = title;

    this.modalMessage = message;

    this.isModalOpen = true;
  }

  /*
  |--------------------------------------------------------------------------
  | MODAL ERROR
  |--------------------------------------------------------------------------
  */

  showError(
    title: string,
    message: string
  ): void {

    this.modalType = 'error';

    this.modalTitle = title;

    this.modalMessage = message;

    this.isModalOpen = true;
  }

  /*
  |--------------------------------------------------------------------------
  | CERRAR MODAL
  |--------------------------------------------------------------------------
  */

  closeModal(): void {

    this.isModalOpen = false;
  }

  /*
  |--------------------------------------------------------------------------
  | ERROR
  |--------------------------------------------------------------------------
  */

  private getErrorMessage(
    error: unknown
  ): string {

    return error instanceof Error
      ? error.message
      : 'Ocurrió un error inesperado.';
  }

  /*
  |--------------------------------------------------------------------------
  | LOGOUT
  |--------------------------------------------------------------------------
  */

  async logout(): Promise<void> {

    await this.authService.logout();

    await this.router.navigateByUrl(
      '/login',
      {
        replaceUrl: true,
      }
    );
  }
}