import SemesterToggle from "./SemesterToggle";

function Navbar({ semester, onSemesterChange }) {
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <div className="site-nav-primary">
          <a className="site-brand" href="#top">
            <span>Course Planner</span>
          </a>
        </div>
        <SemesterToggle semester={semester} onChange={onSemesterChange} />
      </nav>
    </header>
  );
}

export default Navbar;