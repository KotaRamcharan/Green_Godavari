export type UserRole = 'OWNER' | 'STAFF' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  businessId: string;
  businessName?: string;
  avatarUrl?: string;
  permissions: string[];
  mustChangePassword?: boolean;
  language: string;
  darkMode: boolean;
}

export interface AuthSession {
  user: User;
  accessToken: string;
  refreshToken: string;
}
