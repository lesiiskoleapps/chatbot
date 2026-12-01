import { Routes, Route, Navigate } from 'react-router-dom';
import { auth } from './api.js';
import Layout from './components/Layout.jsx';
import { Toaster } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import PublicChat from './pages/PublicChat.jsx';
import Dashboard from './pages/Dashboard.jsx';
import TestChat from './pages/TestChat.jsx';
import Chats from './pages/Chats.jsx';
import Leads from './pages/Leads.jsx';
import Training from './pages/Training.jsx';
import WhatsApp from './pages/WhatsApp.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Trainers from './pages/Trainers.jsx';
import Script from './pages/Script.jsx';

function Protected({ children }) {
  return auth.get() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <>
    <Toaster />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/chat" element={<PublicChat />} />
      <Route path="/admin" element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="test" element={<TestChat />} />
        <Route path="chats" element={<Chats />} />
        <Route path="chats/:id" element={<Chats />} />
        <Route path="leads" element={<Leads />} />
        <Route path="training" element={<Training />} />
        <Route path="whatsapp" element={<WhatsApp />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="trainers" element={<Trainers />} />
        <Route path="script" element={<Script />} />
      </Route>
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
    </>
  );
}
