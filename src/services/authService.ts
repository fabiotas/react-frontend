import api from './api';
import { isNetworkError } from './api';
import { AuthResponse, LoginCredentials, RegisterData, User, ApiResponse, UpdateUserData } from '../types';

export type AccountApprovalStatus = 'pending' | 'approved' | 'rejected' | 'blocked';

export interface ApprovalErrorResponse {
  success: false;
  message: string;
  approvalStatus: Exclude<AccountApprovalStatus, 'approved'>;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const response = await api.post<AuthResponse>('/auth/login', credentials);
      return response.data;
    } catch (error: any) {
      if (isNetworkError(error)) {
        throw new Error('Erro ao fazer login: ' + error.message);
      }
      // Re-throw para que o componente possa tratar
      throw error;
    }
  },

  async register(data: RegisterData): Promise<AuthResponse> {
    try {
      const response = await api.post<AuthResponse>('/auth/register', data);
      return response.data;
    } catch (error: any) {
      if (isNetworkError(error)) {
        throw new Error('Erro ao criar o login: ' + error.message);
      }
      
      // Tratar erros HTTP específicos
      if (error.response?.status === 400) {
        const errorMessage = error.response?.data?.error || error.response?.data?.message;
        
        // Tratamento específico para erro de validação de email do SendGrid
        if (errorMessage === 'Email invalido' || 
            errorMessage?.toLowerCase() === 'email inválido' ||
            errorMessage?.toLowerCase().includes('email invalido')) {
          throw new Error('Email inválido. Por favor, verifique o endereço de email.');
        }
        
        // Mensagens específicas baseadas na resposta do backend
        if (errorMessage?.toLowerCase().includes('email') || 
            errorMessage?.toLowerCase().includes('já existe') ||
            errorMessage?.toLowerCase().includes('ja esta cadastrado') ||
            errorMessage?.toLowerCase().includes('already exists') ||
            errorMessage?.toLowerCase().includes('duplicate')) {
          throw new Error('Este email já está cadastrado. Use outro email ou faça login.');
        }
        
        // Mensagens de validação
        if (errorMessage?.toLowerCase().includes('senha') || 
            errorMessage?.toLowerCase().includes('password')) {
          throw new Error(errorMessage || 'A senha não atende aos requisitos.');
        }
        
        if (errorMessage?.toLowerCase().includes('nome') || 
            errorMessage?.toLowerCase().includes('name')) {
          throw new Error(errorMessage || 'O nome fornecido é inválido.');
        }
        
        // Usar a mensagem do backend se disponível, caso contrário usar genérica
        throw new Error(errorMessage || 'Dados inválidos. Verifique os campos e tente novamente.');
      }
      
      if (error.response?.status === 409) {
        throw new Error('Este email já está cadastrado. Use outro email ou faça login.');
      }
      
      // Re-throw para que o componente possa tratar
      throw error;
    }
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },

  async getMe(): Promise<ApiResponse<User>> {
    const response = await api.get<ApiResponse<User>>('/auth/me');
    return response.data;
  },

  async updateMe(data: UpdateUserData): Promise<ApiResponse<User>> {
    const response = await api.put<ApiResponse<User>>('/auth/me', data);
    return response.data;
  },
};


