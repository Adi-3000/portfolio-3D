import { Suspense, lazy } from 'react'
import { WorldProvider, useWorld } from './context/WorldContext.jsx'
import { PortfolioWorld } from './game/PortfolioWorld.jsx'
import { HUD } from './components/HUD.jsx'
import { DiveOverlay } from './components/DiveOverlay.jsx'
import { MobileControls } from './components/MobileControls.jsx'
import { LoadingScreen } from './components/LoadingScreen.jsx'

const AssetShowcase = lazy(() => import('./models/AssetShowcase.jsx'))
const PortfolioDrawer = lazy(() => import('./components/PortfolioDrawer.jsx'))

function PortfolioShell() {
  const { showAssetShowcase, setShowAssetShowcase, worldReady } = useWorld()

  if (showAssetShowcase) {
    return (
      <div style={{ position: 'relative', width: '100vw', height: '100dvh', overflow: 'hidden' }}>
        <Suspense fallback={<LoadingScreen ready={false} />}>
          <AssetShowcase />
        </Suspense>
        <button
          type="button"
          onClick={() => setShowAssetShowcase(false)}
          style={{
            position: 'fixed',
            top: 16,
            right: 16,
            zIndex: 50,
            padding: '8px 14px',
            borderRadius: 999,
            border: '1px solid rgba(255, 255, 255, 0.3)',
            background: 'rgba(20, 26, 36, 0.72)',
            color: '#fff6e4',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            backdropFilter: 'blur(8px)',
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.22)',
          }}
        >
          Back to Portfolio World
        </button>
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100dvh', overflow: 'hidden' }}>
      <PortfolioWorld />
      <HUD />
      <MobileControls />
      <DiveOverlay />
      <Suspense fallback={null}>
        <PortfolioDrawer />
      </Suspense>
      <LoadingScreen ready={worldReady} />
    </div>
  )
}

export default function App() {
  return (
    <WorldProvider>
      <PortfolioShell />
    </WorldProvider>
  )
}
