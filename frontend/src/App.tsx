import { useEffect } from 'react';
import { useAuthStore } from '@/stores';
import { initSocket } from '@/lib';
import { AppRoutes } from '@/routes';

export default function App() {
  const { user, accessToken } = useAuthStore();

  useEffect(() => {
    if (accessToken && user?.role) {
      // Set portal theme dataset on root
      document.body.dataset.portal = user.role === 'OWNER' ? 'owner' : 'staff';
      initSocket(accessToken);
    }
  }, [accessToken, user?.role]);

  return <AppRoutes />;
}
