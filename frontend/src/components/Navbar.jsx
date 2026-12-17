import SemesterToggle from "./SemesterToggle";
import { MoonIcon, SunIcon } from "./Icons";

function Navbar({ semester, onSemesterChange, theme = "light", onThemeToggle }) {
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <div className="site-nav-primary">
          <a className="site-brand" href="#top">
            <span>Course Planner</span>
          </a>
        </div>
        <div className="site-nav-controls">
          <SemesterToggle semester={semester} onChange={onSemesterChange} />
          {onThemeToggle && (
            <button
              type="button"
              className="theme-toggle"
              onClick={onThemeToggle}
              aria-label={label}
              aria-pressed={isDark}
              title={label}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
