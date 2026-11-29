function ClearSelectionButton({ label, confirmation, disabled, onClear }) {
  function handleClick() {
    if (window.confirm(confirmation)) onClear();
  }

  return (
    <button
      type="button"
      className="clear-selection-button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={handleClick}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
      </svg>
    </button>
  );
}

export default ClearSelectionButton;
