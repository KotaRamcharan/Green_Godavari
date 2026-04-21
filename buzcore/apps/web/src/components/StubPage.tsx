// Shared stub template for all remaining owner pages
// Each follows the same pattern — replace content with module-specific UI

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';

type StubPageProps = { title: string; icon: string; description: string; children?: React.ReactNode };

export function StubPage({ title, icon, description, children }: StubPageProps) {
  return (
    <div>
      <div className="page-header">
        <h1>{icon} {title}</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>{description}</p>
      </div>
      <div className="page-body">{children}</div>
    </div>
  );
}
