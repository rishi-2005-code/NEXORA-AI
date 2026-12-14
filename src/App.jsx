import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
// Add page imports here
import ProtectedRoute from '@/components/ProtectedRoute';
import Layout from '@/components/Layout';
import Home from '@/pages/Home';
import CommunityAccess from '@/pages/CommunityAccess';
import Society from '@/pages/Society';
import Consult from '@/pages/Consult';
import Pharmacy from '@/pages/Pharmacy';
import Watch from '@/pages/Watch';
import Appointments from '@/pages/Appointments';
import AppointmentsNew from '@/pages/AppointmentsNew';
import Snakebite from '@/pages/Snakebite';
import Caregiving from '@/pages/Caregiving';
import Ayush from '@/pages/Ayush';
import ComingSoon from '@/pages/ComingSoon';
import MedicalId from '@/pages/MedicalId';
import Household from '@/pages/Household';
import OneHealth from '@/pages/OneHealth';
import HealthIntelligence from '@/pages/HealthIntelligence';
import CarePlanner from '@/pages/CarePlanner';
import BloodDonor from '@/pages/BloodDonor';
import Responders from '@/pages/Responders';
import EnterpriseDashboard from '@/pages/EnterpriseDashboard';
import HospitalOperations from '@/pages/HospitalOperations';
import Login from '@/pages/Login';
import Migration from '@/pages/Migration';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/society" element={<Society />} />
          <Route path="/community-access" element={<CommunityAccess />} />
          <Route path="/consult" element={<Consult />} />
          <Route path="/pharmacy" element={<Pharmacy />} />
          <Route path="/watch" element={<Watch />} />
          <Route path="/appointments" element={<Appointments />} />
          <Route path="/appointments/new" element={<AppointmentsNew />} />
          <Route path="/snakebite" element={<Snakebite />} />
          <Route path="/caregiving" element={<Caregiving />} />
          <Route path="/ayush" element={<Ayush />} />
          <Route path="/household" element={<Household />} />
          <Route path="/one-health" element={<OneHealth />} />
          <Route path="/health-intelligence" element={<HealthIntelligence />} />
          <Route path="/care-planner" element={<CarePlanner />} />
          <Route path="/medical-id" element={<MedicalId />} />
          <Route path="/blood" element={<BloodDonor />} />
          <Route path="/responders" element={<Responders />} />
          <Route path="/enterprise" element={<EnterpriseDashboard />} />
          <Route path="/migration" element={<Migration />} />
          <Route path="/hospital-operations" element={<HospitalOperations />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router basename="/app">
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
