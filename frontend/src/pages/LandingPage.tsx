import { Link } from 'react-router-dom';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-900 text-lg font-bold text-white">道</span>
            <div>
              <div className="text-sm font-semibold tracking-wide">MICHI</div>
              <div className="text-xs text-slate-500">Traffic Behaviour Research Simulator</div>
            </div>
          </div>
          <nav className="flex items-center gap-5 text-sm text-slate-600">
            <Link to="/docs" className="hover:text-slate-900">
              Documentation
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-xs font-semibold tracking-widest text-blue-800 uppercase">Browser-based driving research platform</p>
        <h1 className="mt-3 max-w-3xl text-4xl leading-tight font-semibold text-slate-900">
          A 3-D Japanese urban driving environment for traffic-psychology research and road-safety education.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">
          Drive a right-hand-drive car through a fictional Japanese neighbourhood with left-side traffic, signalised
          intersections, 止まれ stop signs and posted speed limits. The simulator records driving telemetry and
          behavioural events in simulation time for later analysis.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link to="/drive" className="rounded-md bg-blue-800 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-900">
            Start practice drive
          </Link>
          <Link to="/docs" className="rounded-md border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Read the documentation
          </Link>
        </div>

        <div className="mt-14 grid gap-6 border-t border-slate-200 pt-10 sm:grid-cols-3">
          <div>
            <h2 className="text-sm font-semibold">Participants</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Practice drive is available now. Consent, pseudonymous IDs and assigned experiments arrive with the research
              back end.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Researchers</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              The researcher portal (projects, conditions, session inspection, exports) is planned for development phase 4
              and is not yet available.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold">Status</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Phase 1 prototype. Vehicle dynamics are simplified and not validated against real-world driving; calibrate
              and pilot before research use.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
