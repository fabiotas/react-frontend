import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { AuthResponse, LoginCredentials, RegisterData, User } from '../types';
import { authService } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalize(user: User): User {
  return { ...user, approvalStatus: user.approvalStatus ?? 'approved' };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    void authService.getMe().then(result => {
      if (mounted && result.success) setUser(normalize(result.data));
    }).catch(() => {
      if (mounted) setUser(null);
    }).finally(() => {
      if (mounted) setIsLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  async function login(credentials: LoginCredentials) {
    const response = await authService.login(credentials);
    if (!response.success) throw new Error(response.message);
    setUser(normalize(response.data.user));
  }

  async function register(data: RegisterData) {
    const response = await authService.register(data);
    if (!response.success) throw new Error(response.message);
    setUser(normalize(response.data.user));
    return response;
  }

  async function logout() {
    await authService.logout();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{
      user, isLoading, isAuthenticated: Boolean(user), login, register, logout,
      updateUser: value => setUser(normalize(value)),
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
