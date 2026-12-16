import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import {
  Building2,
  Download,
  FileWarning,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/categories", label: "Categories", icon: FolderKanban },
  { to: "/companies", label: "Companies", icon: Building2 },
  { to: "/no-website", label: "No Website", icon: Globe },
  { to: "/reports", label: "Audit Reports", icon: FileWarning },
  { to: "/export", label: "Export", icon: Download },
] as const;

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <nav aria-label="Main navigation" className="flex flex-col gap-1 px-md py-lg">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-control px-md py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary ${
              isActive
                ? "bg-sidebar-active text-on-dark"
                : "text-on-dark-muted hover:bg-white/10 hover:text-on-dark"
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-text-primary">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 overflow-y-auto bg-sidebar lg:flex lg:flex-col">
        <div className="border-b border-white/10 px-lg py-xl">
          <span className="block text-base font-bold tracking-tight text-on-dark">
            Website Audit
          </span>
          <span className="block text-xs text-on-dark-muted">Software</span>
        </div>
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-[240px] flex-col bg-sidebar">
            <div className="flex items-center justify-between border-b border-white/10 px-lg py-lg">
              <div>
                <span className="block text-base font-bold text-on-dark">Website Audit</span>
                <span className="block text-xs text-on-dark-muted">Software</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-control p-1 text-on-dark-muted hover:text-on-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border-default bg-surface px-lg py-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-control p-1.5 text-text-secondary hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-text-primary">Website Audit Software</span>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-md sm:p-lg xl:p-2xl">{children}</main>
      </div>
    </div>
  );
}
