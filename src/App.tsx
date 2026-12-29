import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { Spinner } from './components/ui'
import Inicio from './pages/public/Inicio'
import { useConfig } from './lib/config'
import { supabase } from './lib/supabase'
import type { Sitio } from './lib/types'

const Desafio = lazy(() => import('./pages/public/Desafio'))
const Entradas = lazy(() => import('./pages/public/Entradas'))
const MiPedido = lazy(() => import('./pages/public/MiPedido'))
const MiEntrada = lazy(() => import('./pages/public/MiEntrada'))
const Marcas = lazy(() => import('./pages/public/Marcas'))
const MarcaFicha = lazy(() => import('./pages/public/MarcaFicha'))
const BolsaRitual = lazy(() => import('./pages/public/BolsaRitual'))
const SumaTuMarca = lazy(() => import('./pages/public/SumaTuMarca'))
const Info = lazy(() => import('./pages/public/Info'))
const Registro = lazy(() => import('./pages/public/Registro'))
const Propuesta = lazy(() => import('./pages/public/Propuesta'))
const PostularNivel = lazy(() => import('./pages/public/PostularNivel'))
const UniversaClub = lazy(() => import('./pages/public/UniversaClub'))
const ReservaClub = lazy(() => import('./pages/public/ReservaClub'))
const NoEncontrado = lazy(() => import('./pages/public/NoEncontrado'))
const Panel = lazy(() => import('./pages/panel/Panel'))

/** Muestra la sección solo si está habilitada en Configuración → Sitio público; si no, vuelve al inicio. */
function Seccion({ flag, children }: { flag: keyof Sitio | (keyof Sitio)[]; children: React.ReactNode }) {
  const { config, cargando } = useConfig()
  const [logueada, setLogueada] = useState<boolean | null>(null)
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setLogueada(!!data.session)) }, [])
  if (cargando || logueada === null) return <Spinner />
  const flags = Array.isArray(flag) ? flag : [flag]
  if (flags.some((f) => config.sitio[f])) return <>{children}</>
  // Las guardianas logueadas ven la sección oculta para probarla.
  if (logueada) return (
    <>
      <div className="mb-4 rounded-2xl bg-alerta px-4 py-3 text-sm font-bold text-bosque">👀 Vista previa: esta sección está oculta para el público. La ves porque estás logueada en el panel.</div>
      {children}
    </>
  )
  return <Navigate to="/" replace />
}

function ScrollArriba() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <ScrollArriba />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="desafio" element={<Desafio />} />
          <Route path="entradas" element={<Seccion flag="mostrar_entradas"><Entradas /></Seccion>} />
          <Route path="p/:token" element={<MiPedido />} />
          <Route path="e/:token" element={<MiEntrada />} />
          <Route path="marcas" element={<Seccion flag="mostrar_marcas"><Marcas /></Seccion>} />
          <Route path="marcas/:slug" element={<Seccion flag="mostrar_marcas"><MarcaFicha /></Seccion>} />
          <Route path="bolsa-celestial" element={<Seccion flag="mostrar_bolsa"><BolsaRitual /></Seccion>} />
          <Route path="bolsa-ritual" element={<Navigate to="/bolsa-celestial" replace />} />
          <Route path="suma-tu-marca" element={<Seccion flag={['mostrar_postulacion', 'mostrar_propuesta']}><SumaTuMarca /></Seccion>} />
          <Route path="registro/:token" element={<Registro />} />
          <Route path="marcas-aliadas" element={<Seccion flag={['mostrar_propuesta', 'mostrar_marcas']}><Propuesta /></Seccion>} />
          <Route path="propuesta" element={<Navigate to="/marcas-aliadas" replace />} />
          <Route path="postular/:nivel" element={<PostularNivel />} />
          <Route path="info" element={<Seccion flag="mostrar_info"><Info /></Seccion>} />
          <Route path="universa-club" element={<Seccion flag="mostrar_club"><UniversaClub /></Seccion>} />
          {/* Sin Seccion: quien ya reservó entra aunque la página se oculte. */}
          <Route path="universa-club/reserva/:token" element={<ReservaClub />} />
          <Route path="*" element={<NoEncontrado />} />
        </Route>
        <Route path="panel/*" element={<Panel />} />
      </Routes>
    </Suspense>
  )
}
