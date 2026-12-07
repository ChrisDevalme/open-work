import React from 'react'

export function RemoveButton({ label, onClick, disabled }) {
  return <button className="remove-icon" type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
    <span aria-hidden="true">×</span>
  </button>
}
