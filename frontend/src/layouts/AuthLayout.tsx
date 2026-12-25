import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { Suspense } from 'react';
import Loader from '@/components/ui/Loader';
import { Outlet } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

export default function AuthLayout() {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="gg-auth"><aside><AnimatedLogo style={{ width: 'min(440px, 80%)' }} /></aside><main><Suspense fallback={<Loader />}><Outlet /></Suspense></main></div>
      </motion.div>
    </AnimatePresence>
  );
}
