import type { User } from "firebase/auth";
import { FileCheck, FileText, LogOut, Search, Shield, SlidersHorizontal, Star } from "lucide-react";

export type Destination = "jobs" | "applications" | "preferences" | "cv";

const DESTINATIONS = [
  { id: "jobs", label: "Jobs", icon: Search },
  { id: "applications", label: "Applications", icon: FileCheck },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { id: "cv", label: "My CV", icon: FileText },
] as const;

interface NavigationProps { current: Destination | null; onNavigate: (to: Destination) => void }

export function Header({ user, isAdmin, inAdmin, onToggleAdmin, onHome, onLogin, onLogout, loginBusy, navigation }: {
  user: User | null;
  isAdmin: boolean;
  inAdmin: boolean;
  onToggleAdmin: () => void;
  onHome: () => void;
  onLogin: () => void;
  onLogout: () => void;
  loginBusy: boolean;
  /** Left out until the user has a profile, because there is nowhere to go before that. */
  navigation?: NavigationProps;
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-gray-200/70 bg-white/85 backdrop-blur-lg">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 px-4 sm:px-6 h-16">
        <button type="button" onClick={onHome} aria-label="DACH Matcher home"
          className="flex items-center gap-2.5 min-h-11 rounded-xl focus-visible:outline-2 focus-visible:outline-indigo-600">
          <span className="w-9 h-9 bg-linear-to-br from-indigo-500 to-indigo-700 rounded-xl flex items-center justify-center text-white shadow-md shadow-indigo-200 shrink-0">
            <Star size={19} aria-hidden="true" />
          </span>
          <span className="font-bold text-lg tracking-tight text-gray-900 whitespace-nowrap">DACH Matcher</span>
        </button>

        {navigation && (
          <nav aria-label="Main" className="hidden md:flex items-center gap-1">
            {DESTINATIONS.map(({ id, label }) => (
              <button key={id} type="button" onClick={() => navigation.onNavigate(id)}
                aria-current={navigation.current === id ? "page" : undefined}
                className={`min-h-11 px-3.5 rounded-xl text-sm font-semibold transition-colors ${navigation.current === id
                  ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"}`}>
                {label}
              </button>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-1">
          {isAdmin && (
            <button type="button" onClick={onToggleAdmin} aria-label={inAdmin ? "Exit Admin" : "Admin"}
              className={`flex items-center justify-center gap-2 min-h-11 min-w-11 px-3 rounded-xl text-sm font-semibold ${inAdmin ? "bg-indigo-600 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
              <Shield size={18} aria-hidden="true" />
              <span className="hidden lg:inline">{inAdmin ? "Exit Admin" : "Admin"}</span>
            </button>
          )}
          {user ? (
            <>
              <span className="hidden sm:block max-w-32 truncate px-2 text-sm font-medium text-gray-600">
                {user.isAnonymous ? "Guest" : user.displayName}
              </span>
              <button type="button" onClick={onLogout} title="Sign Out" aria-label="Sign Out"
                className="min-h-11 min-w-11 flex items-center justify-center rounded-xl text-gray-600 hover:bg-red-50 hover:text-red-700">
                <LogOut size={20} aria-hidden="true" />
              </button>
            </>
          ) : (
            <button type="button" onClick={onLogin} disabled={loginBusy} aria-busy={loginBusy}
              className="min-h-11 px-5 rounded-xl bg-gray-900 hover:bg-gray-700 text-white text-sm font-semibold disabled:opacity-60">
              {loginBusy ? "Signing in..." : "Login"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

/** The phone version of the main menu, within reach of the thumb. */
export function BottomNavigation({ current, onNavigate }: NavigationProps) {
  return (
    <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-50 grid grid-cols-4 border-t border-gray-200 bg-white/95 backdrop-blur-lg">
      {DESTINATIONS.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" onClick={() => onNavigate(id)} aria-current={current === id ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-1 h-16 text-xs font-semibold ${current === id ? "text-indigo-700" : "text-gray-600"}`}>
          <span className={`flex items-center justify-center w-12 h-7 rounded-full ${current === id ? "bg-indigo-100" : ""}`}>
            <Icon size={20} aria-hidden="true" />
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
