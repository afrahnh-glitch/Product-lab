import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter, Route, Routes, Link } from 'react-router-dom'
import { IN_CLAUDE } from './lib/runtime'

// داخل Claude لا يُسمح بمسارات في الرابط، فالتنقل يبقى داخل الصفحة
const Router = IN_CLAUDE ? MemoryRouter : BrowserRouter
import { Toaster } from 'sonner'
import './index.css'
import { LabProvider } from './hooks/useLab'
import { AppShell } from './components/AppShell'
import { Button, Skeleton } from './components/ui'
import { EmptyState } from './components/common'
import Home from './pages/Home'

const AddProduct = lazy(() => import('./pages/AddProduct'))
const ProductDetail = lazy(() => import('./pages/ProductDetail'))
const Lab = lazy(() => import('./pages/Lab'))
const Routine = lazy(() => import('./pages/Routine'))
const Library = lazy(() => import('./pages/Library'))
const ReportView = lazy(() => import('./pages/ReportView'))

const Fallback = () => (
  <div className="container max-w-4xl space-y-4 pt-8">
    <Skeleton className="h-10 w-1/2" />
    <Skeleton className="h-64" />
  </div>
)

function NotFound() {
  return (
    <div className="container max-w-xl pt-10">
      <EmptyState title="الصفحة غير موجودة" action={<Button asChild><Link to="/">العودة للرئيسية</Link></Button>} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <LabProvider>
        <Suspense fallback={<Fallback />}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Home />} />
              <Route path="add" element={<AddProduct />} />
              <Route path="product/:id" element={<ProductDetail />} />
              <Route path="lab" element={<Lab />} />
              <Route path="routine" element={<Routine />} />
              <Route path="library" element={<Library />} />
              <Route path="report/:id" element={<ReportView />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
        <Toaster position="top-center" dir="rtl" />
      </LabProvider>
    </Router>
  </StrictMode>,
)
