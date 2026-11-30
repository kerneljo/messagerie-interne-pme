import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './AuthContext'
import { ThemeProvider } from './ThemeContext'
import Layout from './components/Layout'
import { Chargement } from './components/ui'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Conversations from './pages/Conversations'
import Profil from './pages/Profil'
import Parametres from './pages/Parametres'
import ProfilUtilisateur from './pages/ProfilUtilisateur'
import Annuaire from './pages/Annuaire'
import Notifications from './pages/Notifications'
import Documents from './pages/Documents'
import Canaux from './pages/Canaux'
import NouveauCanal from './pages/NouveauCanal'
import NouveauGroupe from './pages/NouveauGroupe'
import Plus from './pages/Plus'

// Admin
import AdminLayout from './pages/admin/Layout'
import AdminVueEnsemble from './pages/admin/VueEnsemble'
import AdminUtilisateurs from './pages/admin/Utilisateurs'
import AdminPostes from './pages/admin/Postes'
import AdminServices from './pages/admin/Services'
import AdminRoles from './pages/admin/Roles'
import AdminAudit from './pages/admin/Audit'

function RoutePrivee({ children }) {
  const { utilisateur, chargement } = useAuth()
  if (chargement) return <Chargement />
  return utilisateur ? children : <Navigate to="/login" replace />
}

function RouteAdmin({ children }) {
  const { utilisateur, chargement } = useAuth()
  if (chargement) return <Chargement />
  if (!utilisateur) return <Navigate to="/login" replace />
  if (utilisateur.role?.libelle !== 'Administrateur') return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<RoutePrivee><Layout /></RoutePrivee>}>
              <Route index element={<Dashboard />} />
              <Route path="canaux" element={<Canaux />} />
              <Route path="canaux/nouveau" element={<NouveauCanal />} />
              <Route path="canaux/nouveau-groupe" element={<NouveauGroupe />} />
              <Route path="conversations" element={<Conversations />} />
              <Route path="conversations/:reference" element={<Conversations />} />
              <Route path="annuaire" element={<Annuaire />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="documents" element={<Documents />} />
              <Route path="profil" element={<Profil />} />
              <Route path="parametres/:section?" element={<Parametres />} />
              <Route path="utilisateurs/:matricule" element={<ProfilUtilisateur />} />
              <Route path="plus" element={<Plus />} />

              {/* Administration — layout + sous-routes */}
              <Route
                path="admin"
                element={<RouteAdmin><AdminLayout /></RouteAdmin>}
              >
                <Route index element={<AdminVueEnsemble />} />
                <Route path="utilisateurs" element={<AdminUtilisateurs />} />
                <Route path="postes" element={<AdminPostes />} />
                <Route path="services" element={<AdminServices />} />
                <Route path="roles" element={<AdminRoles />} />
                <Route path="audit" element={<AdminAudit />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
