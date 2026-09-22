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
} from 'ionicons/icons';

import {
  Router,
} from '@angular/router';

import {
  AuthService,
} from '../services/auth.service';

import { Checkin, WellnessService } from '../services/wellness.service';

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

  public surveys: Checkin[] = [];

  public editingId: number | null = null;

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
    }

    await this.loadSurveys();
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
        this.showSuccess('Encuesta actualizada', 'Los cambios se guardaron correctamente.');
        this.cancelEdit();
        return;
      }

      const id = await this.wellnessService.createCheckin(this.survey);
      const savedSurvey = await this.wellnessService.getCheckinById(id);
      if (savedSurvey) {
        this.surveys = [savedSurvey, ...this.surveys.filter((survey) => survey.id !== id)];
      }

      this.showSuccess(
        'Encuesta enviada',
        `La encuesta se guardó correctamente. ID: ${id}`
      );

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
    if (survey.id === undefined || !window.confirm('¿Quieres eliminar este check-in?')) return;

    try {
      await this.wellnessService.deleteCheckin(survey.id);
      this.surveys = this.surveys.filter((item) => item.id !== survey.id);
      if (this.editingId === survey.id) this.cancelEdit();
      this.showSuccess('Encuesta eliminada', 'El registro se eliminó correctamente.');
    } catch (error) {
      this.showError('Error al eliminar', this.getErrorMessage(error));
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
        } catch {
          this.surveys = (await this.wellnessService.getAllCheckins())
            .filter((survey) => Number(survey.user_id) === Number(user.id));
        }
      }

    } catch (error) {

      this.showError(
        'Error',
        this.getErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | ELIMINAR
  |--------------------------------------------------------------------------
  */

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