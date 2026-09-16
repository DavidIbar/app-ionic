import { Injectable } from '@angular/core';
import axios, { AxiosError } from 'axios';

const SURVEY_URL = 'http://localhost/ionic_api/survey.php';

export interface Survey {
  id?: number;
  name: string;
  email: string;
  age: number | null;
  role: string;
  recommendation: string;
  useful: string;
  comment: string;
  created_at?: string;
  updated_at?: string;
}

interface ApiSuccess {
  ok: true;
  message: string;
  id?: number;
  survey?: Survey;
  surveys?: Survey[];
}

interface ApiError {
  ok: false;
  message: string;
}

type ApiResponse = ApiSuccess | ApiError;

@Injectable({
  providedIn: 'root',
})
export class SurveyService {

  /*
  |--------------------------------------------------------------------------
  | GET - Obtener todas
  |--------------------------------------------------------------------------
  */

  async getSurveys(): Promise<Survey[]> {

    try {

      const response = await axios.get<ApiResponse>(
        SURVEY_URL
      );

      if (!response.data.ok) {
        throw new Error(response.data.message);
      }

      return response.data.surveys ?? [];

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | GET - Obtener una
  |--------------------------------------------------------------------------
  */

  async getSurvey(id: number): Promise<Survey> {

    try {

      const response = await axios.get<ApiResponse>(
        SURVEY_URL,
        {
          params: { id }
        }
      );

      if (!response.data.ok || !response.data.survey) {

        throw new Error(
          response.data.message || 'No se encontró la encuesta.'
        );
      }

      return response.data.survey;

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | POST - Crear
  |--------------------------------------------------------------------------
  */

  async createSurvey(
    survey: Survey
  ): Promise<number> {

    try {

      const response = await axios.post<ApiResponse>(
        SURVEY_URL,
        survey,
        {
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.data.ok) {

        throw new Error(
          response.data.message
        );
      }

      return response.data.id ?? 0;

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | PUT - Actualizar completa
  |--------------------------------------------------------------------------
  */

  async updateSurvey(
    id: number,
    survey: Survey
  ): Promise<void> {

    try {

      const response = await axios.put<ApiResponse>(
        SURVEY_URL,
        survey,
        {
          params: { id },

          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.data.ok) {

        throw new Error(
          response.data.message
        );
      }

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | PATCH - Actualización parcial
  |--------------------------------------------------------------------------
  */

  async patchSurvey(
    id: number,
    data: Partial<Survey>
  ): Promise<void> {

    try {

      const response = await axios.patch<ApiResponse>(
        SURVEY_URL,
        data,
        {
          params: { id },

          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.data.ok) {

        throw new Error(
          response.data.message
        );
      }

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | DELETE
  |--------------------------------------------------------------------------
  */

  async deleteSurvey(id: number): Promise<void> {

    try {

      const response = await axios.delete<ApiResponse>(
        SURVEY_URL,
        {
          params: { id }
        }
      );

      if (!response.data.ok) {

        throw new Error(
          response.data.message
        );
      }

    } catch (error) {

      throw new Error(
        this.extractErrorMessage(error)
      );
    }
  }

  /*
  |--------------------------------------------------------------------------
  | ERRORES
  |--------------------------------------------------------------------------
  */

  private extractErrorMessage(
    error: unknown
  ): string {

    if (axios.isAxiosError(error)) {

      const axiosError =
        error as AxiosError<ApiError>;

      const backendMessage =
        axiosError.response?.data?.message;

      if (backendMessage) {
        return backendMessage;
      }

      if (axiosError.code === 'ERR_NETWORK') {

        return 'No se pudo conectar con el servidor. Verifica XAMPP y la URL del API.';
      }

      if (axiosError.response?.status === 404) {

        return 'El endpoint de la API no fue encontrado.';
      }

      if (axiosError.response?.status === 500) {

        return 'Ocurrió un error interno en el servidor.';
      }
    }

    return error instanceof Error
      ? error.message
      : 'Ocurrió un error inesperado.';
  }
}