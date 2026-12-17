import { CloseIcon } from "./Icons";

function CloseButton({ className = "", onClick, ariaLabel = "Close" }) {
  return (
    <button
      type="button"
      className={`panel-close-button${className ? ` ${className}` : ""}`}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <CloseIcon />
    </button>
  );
}

export default CloseButton;
