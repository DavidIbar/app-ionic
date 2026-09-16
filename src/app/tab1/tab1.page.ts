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

      const id = await this.wellnessService.createCheckin(this.survey);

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

      await this.loadSurveys();

    } catch (error) {

      this.showError(
        'Error al guardar',
        this.getErrorMessage(error)
      );

    } finally {

      this.isSubmitting = false;
    }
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
        this.surveys = await this.wellnessService.getHistory(user.id);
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