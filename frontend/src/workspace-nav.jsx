import React from 'react'

export const pages = [
  { path: '/', label: 'Overview', icon: 'M3 10 12 3l9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 21v-8h6v8' },
  { path: '/updates', label: 'Weekly updates', short: 'Weekly', icon: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M8 3v4m8-4v4M3 10h18 M9 15l2 2 4-4' },
  { path: '/quarterly', label: 'Quarterly updates', short: 'Quarterly', icon: 'M5 21V4 M5 5c4-5 9 4 15-1v11c-6 5-11-4-15 1' },
  { path: '/year', label: 'Year summary', short: 'Year', icon: 'M4 4v16h16 M8 16v-4m4 4V8m4 8v-6m4 6V5' },
  { path: '/projects', label: 'Projects', icon: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M8 13h8' },
  { path: '/boards', label: 'Boards', icon: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 4v16m6-16v16' },
  { path: '/profile', label: 'Profile', icon: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2' },
]

export function WorkspaceNav({ page, openPage }) {
  return <nav className="workspace-nav" aria-label="Workspace pages">
    {pages.map(item => <a key={item.path} href={item.path} aria-label={item.label}
      aria-current={page === item.path ? 'page' : undefined} onClick={event => openPage(event, item.path)}>
      <svg className="workspace-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d={item.icon} />
      </svg>
      <span className="workspace-nav-label">{item.label}</span>
      <span className="workspace-nav-short">{item.short ?? item.label}</span>
    </a>)}
  </nav>
}
