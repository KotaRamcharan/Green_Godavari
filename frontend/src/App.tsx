import { useEffect } from 'react';
import { useAuthStore } from '@/stores';
import { disconnectSocket, initSocket } from '@/lib';
import { AppRoutes } from '@/routes';

export default function App() {
  const { user, accessToken } = useAuthStore();

  useEffect(() => {
    if (accessToken && user?.role) {
      // Set portal theme dataset on root
      document.body.dataset.portal =
        user.role === 'OWNER' || user.role === 'ADMIN' ? 'owner' : 'staff';
      initSocket(accessToken);
    } else {
      disconnectSocket();
      delete document.body.dataset.portal;
    }
  }, [accessToken, user?.role]);

  return <AppRoutes />;
}
