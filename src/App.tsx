/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { DemoPanel } from './components/DemoPanel';
import { Navbar } from './components/Navbar';
import { OrbitalLoader } from './components/OrbitalLoader';
import { StarfieldCanvas } from './components/StarfieldCanvas';
import { ToastContainer } from './components/ToastContainer';
import { AboutPage } from './pages/AboutPage';
import { FacultyPortal } from './pages/FacultyPortal';
import { LoginPage } from './pages/LoginPage';
import { SecurityPortal } from './pages/SecurityPortal';
import { SelfTestPage } from './pages/SelfTestPage';
import { StaffDashboard } from './pages/StaffDashboard';
import { StudentPortal } from './pages/StudentPortal';
import { WelfareDesk } from './pages/WelfareDesk';
import { CampusProvider, useCampusStore } from './store/useCampusStore';

function normalizeHash(raw: string): string {
  if (!raw || raw === '#' || raw === '#/') return '#/';
  if (raw.startsWith('#/')) return raw;
  return '#/';
}

function CampusShell() {
  const { currentUser, loginAs } = useCampusStore();
  const [route, setRoute] = useState<string>(() => normalizeHash(window.location.hash));
  const [booting, setBooting] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [demoTrigger, setDemoTrigger] = useState<{ id: number; text: string } | null>(null);

  useEffect(() => {
    if (!booting) return;
    const t = window.setTimeout(() => setBooting(false), 650);
    return () => window.clearTimeout(t);
  }, [booting]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(normalizeHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((hash: string) => {
    const target = normalizeHash(hash);
    if (window.location.hash !== target) {
      window.location.hash = target;
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleTriggerVagueAC = useCallback(() => {
    loginAs('usr-aman');
    navigate('#/student');
    setDemoTrigger({ id: Date.now(), text: 'AC kharab hai' });
  }, [loginAs, navigate]);

  // Role route guards
  let activeView: React.ReactNode;
  if (route === '#/about') {
    activeView = <AboutPage onNavigate={navigate} />;
  } else if (route === '#/selftest') {
    activeView = <SelfTestPage />;
  } else if (route === '#/student') {
    if (!currentUser || currentUser.role !== 'student') {
      activeView = <LoginPage onNavigate={navigate} />;
    } else {
      activeView = <StudentPortal demoTrigger={demoTrigger} />;
    }
  } else if (route === '#/staff') {
    if (!currentUser || currentUser.role !== 'staff') {
      activeView = <LoginPage onNavigate={navigate} />;
    } else {
      activeView = <StaffDashboard />;
    }
  } else if (route === '#/welfare') {
    if (!currentUser || currentUser.role !== 'welfare') {
      activeView = <LoginPage onNavigate={navigate} />;
    } else {
      activeView = <WelfareDesk />;
    }
  } else if (route === '#/faculty') {
    if (!currentUser || currentUser.role !== 'faculty') {
      activeView = <LoginPage onNavigate={navigate} />;
    } else {
      activeView = <FacultyPortal />;
    }
  } else if (route === '#/security') {
    if (!currentUser || currentUser.role !== 'security') {
      activeView = <LoginPage onNavigate={navigate} />;
    } else {
      activeView = <SecurityPortal />;
    }
  } else {
    activeView = <LoginPage onNavigate={navigate} />;
  }

  return (
    <div className="relative min-h-screen bg-[#F4F7FB] text-[#0A1020] dark:bg-[#05070F] dark:text-[#EBF2FF] transition-colors">
      {booting && <OrbitalLoader fullScreen label="Aligning orbits…" />}
      <StarfieldCanvas />
      <Navbar currentRoute={route} onNavigate={navigate} />
      {activeView}
      <DemoPanel onNavigate={navigate} onTriggerVagueAC={handleTriggerVagueAC} />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <CampusProvider>
      <CampusShell />
    </CampusProvider>
  );
}
