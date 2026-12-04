import React, { useEffect, useCallback, useState } from 'react'
import { useWorld } from '../context/WorldContext.jsx'
import { ABOUT_ME, CONTACT, PROJECTS, SKILLS, EXPERIENCE } from '../data/portfolioData.js'

const THEME = {
  parchment: '#FBF4E4',
  parchmentDark: '#F2E7CE',
  slate: '#223038',
  slateMuted: '#4A5D68',
  gold: '#E8B84B',
  goldDeep: '#B5831F',
  teal: '#2CC8DB',
  tealDeep: '#188896',
  border: 'rgba(181, 131, 31, 0.42)',
}

function EmblemIcon({ emblem, color = THEME.teal }) {
  switch (emblem) {
    case 'gem':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 4h12l4 6-10 11L2 10l4-6z" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M2 10h20M12 21L8 10l4-6 4 6-4 11z" stroke={color} strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      )
    case 'ring':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" stroke={color} strokeWidth="2.4" />
          <circle cx="12" cy="12" r="3" fill={color} fillOpacity="0.35" />
        </svg>
      )
    case 'cube':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke={color} strokeWidth="1.5" />
        </svg>
      )
    case 'star':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l2.6 5.6 6.2.8-4.5 4.3 1.1 6.1L12 16.8l-5.4 3 1.1-6.1-4.5-4.3 6.2-.8L12 3z" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
    case 'compass':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.8" />
          <path d="M15.5 8.5l-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2z" fill={color} />
        </svg>
      )
    case 'code':
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
  }
}

function AboutPanelContent() {
  const about = ABOUT_ME || {}
  const highlights = Array.isArray(about.storyHighlights) ? about.storyHighlights : []
  const interests = Array.isArray(about.interests) ? about.interests : []
  const quickFacts = Array.isArray(about.quickFacts) ? about.quickFacts : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div
        style={{
          background: THEME.parchmentDark,
          border: `1px solid ${THEME.border}`,
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', alignItems: 'baseline' }}>
          <h3 style={{ margin: 0, fontSize: '20px', color: THEME.slate }}>{about.name || 'Island Explorer'}</h3>
          {about.location && (
            <span style={{ fontSize: '12px', fontWeight: 600, color: THEME.tealDeep }}>
              {about.location}
            </span>
          )}
        </div>
        {about.role && (
          <p style={{ margin: '4px 0 10px', fontSize: '13px', fontWeight: 700, color: THEME.goldDeep }}>
            {about.role}
          </p>
        )}
        <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.65, color: THEME.slate }}>
          {about.bio}
        </p>
      </div>

      {quickFacts.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
          {quickFacts.map((fact, idx) => (
            <div
              key={idx}
              style={{
                background: 'rgba(255, 255, 255, 0.55)',
                border: `1px solid ${THEME.border}`,
                borderRadius: '10px',
                padding: '10px 12px',
              }}
            >
              {typeof fact === 'string' ? (
                <span style={{ fontSize: '12px', fontWeight: 600, color: THEME.slate }}>{fact}</span>
              ) : (
                <>
                  <div style={{ fontSize: '11px', color: THEME.slateMuted, fontWeight: 600 }}>{fact.label}</div>
                  <div style={{ fontSize: '13px', color: THEME.slate, fontWeight: 700, marginTop: '2px' }}>{fact.value}</div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {highlights.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 10px', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.06em', color: THEME.goldDeep }}>
            Story Highlights
          </h4>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {highlights.map((item, idx) => (
              <li key={idx} style={{ fontSize: '13.5px', lineHeight: 1.55, color: THEME.slate }}>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      {about.education && (
        <div
          style={{
            background: 'rgba(44, 200, 219, 0.08)',
            border: '1px solid rgba(44, 200, 219, 0.35)',
            borderRadius: '12px',
            padding: '12px 14px',
          }}
        >
          <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, color: THEME.tealDeep, marginBottom: '4px' }}>
            Education
          </div>
          {typeof about.education === 'string' ? (
            <div style={{ fontSize: '13.5px', color: THEME.slate, fontWeight: 600 }}>{about.education}</div>
          ) : (
            <div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: THEME.slate }}>{about.education.degree || about.education.title}</div>
              <div style={{ fontSize: '12.5px', color: THEME.slateMuted, marginTop: '2px' }}>
                {[about.education.school || about.education.institution, about.education.period || about.education.year].filter(Boolean).join(' • ')}
              </div>
            </div>
          )}
        </div>
      )}

      {interests.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 8px', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.06em', color: THEME.goldDeep }}>
            Interests
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
            {interests.map((interest, idx) => (
              <span
                key={idx}
                style={{
                  background: THEME.parchmentDark,
                  border: `1px solid ${THEME.border}`,
                  color: THEME.slate,
                  borderRadius: '999px',
                  padding: '5px 11px',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                {interest}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ProjectPanelContent({ projectId, onSelectProject }) {
  const projects = Array.isArray(PROJECTS) ? PROJECTS : []
  if (projects.length === 0) {
    return <p style={{ color: THEME.slateMuted }}>No projects available.</p>
  }

  const currentIdx = Math.max(0, projects.findIndex((p) => p.id === projectId))
  const project = projects[currentIdx] || projects[0]
  const prevProject = projects[(currentIdx - 1 + projects.length) % projects.length]
  const nextProject = projects[(currentIdx + 1) % projects.length]
  const accent = project.accentColor || project.fishColor || THEME.teal

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Project Header + Fish Emblem Badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          background: THEME.parchmentDark,
          border: `1.5px solid ${THEME.border}`,
          borderRadius: '14px',
          padding: '14px 16px',
        }}
      >
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: THEME.slate,
            border: `2px solid ${accent}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: `0 4px 14px ${accent}44`,
          }}
        >
          <EmblemIcon emblem={project.emblem} color={accent} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '18px', color: THEME.slate }}>{project.title}</h3>
            {typeof project.depthLayer === 'number' && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: THEME.tealDeep,
                  background: 'rgba(44, 200, 219, 0.14)',
                  border: '1px solid rgba(44, 200, 219, 0.4)',
                  borderRadius: '999px',
                  padding: '2px 8px',
                }}
              >
                {Math.round(project.depthLayer * 30)}m Depth
              </span>
            )}
          </div>
          {project.tagline && (
            <p style={{ margin: '4px 0 0', fontSize: '13px', fontWeight: 600, color: THEME.goldDeep }}>
              {project.tagline}
            </p>
          )}
        </div>
      </div>

      {/* Description */}
      <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.65, color: THEME.slate }}>
        {project.description}
      </p>

      {/* Tech Stack */}
      {Array.isArray(project.techStack) && project.techStack.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 8px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.06em', color: THEME.goldDeep }}>
            Tech Stack
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {project.techStack.map((tech, idx) => (
              <span
                key={idx}
                style={{
                  background: THEME.slate,
                  color: THEME.parchment,
                  borderRadius: '8px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Highlights */}
      {Array.isArray(project.highlights) && project.highlights.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 8px', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.06em', color: THEME.goldDeep }}>
            Key Highlights
          </h4>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {project.highlights.map((hl, idx) => (
              <li key={idx} style={{ fontSize: '13.5px', lineHeight: 1.5, color: THEME.slate }}>
                {hl}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Links */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '4px' }}>
        {project.liveUrl && (
          <a
            href={project.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              textDecoration: 'none',
              background: THEME.gold,
              color: THEME.slate,
              fontWeight: 700,
              fontSize: '13px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: `1.5px solid ${THEME.goldDeep}`,
            }}
          >
            Live Demo ↗
          </a>
        )}
        {project.repoUrl && (
          <a
            href={project.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              textDecoration: 'none',
              background: THEME.slate,
              color: THEME.parchment,
              fontWeight: 700,
              fontSize: '13px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: `1.5px solid ${THEME.slate}`,
            }}
          >
            GitHub Repo ↗
          </a>
        )}
      </div>

      {/* Prev / Next Project Switcher */}
      {projects.length > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            marginTop: '6px',
            paddingTop: '14px',
            borderTop: `1px solid ${THEME.border}`,
          }}
        >
          <button
            type="button"
            onClick={() => onSelectProject(prevProject.id)}
            style={{
              cursor: 'pointer',
              background: THEME.parchmentDark,
              color: THEME.slate,
              border: `1px solid ${THEME.border}`,
              borderRadius: '9px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            ← {prevProject.title}
          </button>
          <span style={{ fontSize: '12px', fontWeight: 600, color: THEME.slateMuted }}>
            {currentIdx + 1} / {projects.length}
          </span>
          <button
            type="button"
            onClick={() => onSelectProject(nextProject.id)}
            style={{
              cursor: 'pointer',
              background: THEME.parchmentDark,
              color: THEME.slate,
              border: `1px solid ${THEME.border}`,
              borderRadius: '9px',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {nextProject.title} →
          </button>
        </div>
      )}
    </div>
  )
}

function SkillsPanelContent() {
  const categories = Array.isArray(SKILLS) ? SKILLS : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {categories.map((cat) => {
        const crystal = cat.crystalColor || THEME.teal
        return (
          <div
            key={cat.id || cat.title}
            style={{
              background: THEME.parchmentDark,
              border: `1.5px solid ${THEME.border}`,
              borderRadius: '14px',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <span
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: THEME.slate,
                  border: `1.5px solid ${crystal}`,
                  color: crystal,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '14px',
                  fontWeight: 800,
                  boxShadow: `0 0 12px ${crystal}33`,
                }}
              >
                {cat.runeSymbol || '◆'}
              </span>
              <h3 style={{ margin: 0, fontSize: '15px', color: THEME.slate }}>{cat.title}</h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {(cat.items || []).map((skill, idx) => {
                const name = typeof skill === 'string' ? skill : skill.name
                const level = typeof skill === 'object' && typeof skill.level === 'number' ? skill.level : 80
                const pct = level <= 1 ? Math.round(level * 100) : Math.min(100, Math.max(0, level))

                return (
                  <div key={idx}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 700,
                          color: THEME.slate,
                          background: 'rgba(255,255,255,0.65)',
                          border: `1px solid ${crystal}66`,
                          borderRadius: '6px',
                          padding: '2px 8px',
                        }}
                      >
                        {name}
                      </span>
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: THEME.slateMuted }}>{pct}%</span>
                    </div>
                    <div
                      style={{
                        height: '7px',
                        width: '100%',
                        borderRadius: '999px',
                        background: 'rgba(34, 48, 56, 0.12)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background: `linear-gradient(90deg, ${crystal}, ${THEME.gold})`,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ExperiencePanelContent() {
  const items = Array.isArray(EXPERIENCE) ? EXPERIENCE : []

  return (
    <div style={{ position: 'relative', paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          position: 'absolute',
          left: '7px',
          top: '8px',
          bottom: '8px',
          width: '2px',
          background: `linear-gradient(180deg, ${THEME.gold}, ${THEME.teal})`,
          borderRadius: '2px',
        }}
      />

      {items.map((entry, idx) => (
        <div key={entry.id || idx} style={{ position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              left: '-20px',
              top: '14px',
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              background: THEME.gold,
              border: `2.5px solid ${THEME.slate}`,
            }}
          />

          <div
            style={{
              background: THEME.parchmentDark,
              border: `1.5px solid ${THEME.border}`,
              borderRadius: '14px',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: THEME.slate,
                  background: 'rgba(232, 184, 75, 0.28)',
                  border: '1px solid rgba(181, 131, 31, 0.45)',
                  borderRadius: '999px',
                  padding: '2px 9px',
                }}
              >
                {entry.period}
              </span>
              {entry.location && (
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: THEME.slateMuted }}>{entry.location}</span>
              )}
            </div>

            <h3 style={{ margin: '4px 0 2px', fontSize: '16px', color: THEME.slate }}>{entry.role}</h3>
            <div style={{ fontSize: '13px', fontWeight: 700, color: THEME.tealDeep, marginBottom: '8px' }}>
              {entry.company}
            </div>

            {entry.summary && (
              <p style={{ margin: '0 0 8px', fontSize: '13.5px', lineHeight: 1.55, color: THEME.slate }}>
                {entry.summary}
              </p>
            )}

            {Array.isArray(entry.achievements) && entry.achievements.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: '17px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {entry.achievements.map((ach, aIdx) => (
                  <li key={aIdx} style={{ fontSize: '12.8px', lineHeight: 1.5, color: THEME.slate }}>
                    {ach}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function ContactPanelContent() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        style={{
          background: THEME.parchmentDark,
          border: `1px solid ${THEME.border}`,
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <h3 style={{ margin: '0 0 6px', fontSize: '18px', color: THEME.slate }}>{CONTACT.headline}</h3>
        <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.6, color: THEME.slateMuted }}>
          {CONTACT.availability}
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
        <a
          href={`mailto:${CONTACT.email}`}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#FFFFFF',
            border: `1px solid ${THEME.border}`,
            color: THEME.slate,
            textDecoration: 'none',
            fontWeight: 700,
            fontSize: '13.5px',
          }}
        >
          <span>Email</span>
          <span style={{ color: THEME.tealDeep }}>{CONTACT.email}</span>
        </a>
        {[
          { label: 'GitHub', url: CONTACT.github },
          { label: 'LinkedIn', url: CONTACT.linkedin },
          { label: 'X / Twitter', url: CONTACT.x },
        ].map((link) => (
          <a
            key={link.label}
            href={link.url}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 14px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: `1px solid ${THEME.border}`,
              color: THEME.slate,
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '13.5px',
            }}
          >
            <span>{link.label}</span>
            <span style={{ color: THEME.goldDeep }}>Open ↗</span>
          </a>
        ))}
      </div>
    </div>
  )
}

const PANEL_TITLES = {
  about: { badge: 'Campfire Chronicle', title: 'About Me' },
  contact: { badge: 'Crossroads Postbox', title: 'Contact' },
  project: { badge: 'Bay Discovery', title: 'Project Spotlight' },
  skills: { badge: 'Rune Shrine', title: 'Skills & Craft' },
  experience: { badge: 'Lookout Tower', title: 'Experience Timeline' },
}

export function PortfolioDrawer() {
  const { activePanel, closePanel, setPlayerMode, playerMode, openPanel } = useWorld()
  const [isPortraitPhone, setIsPortraitPhone] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768 && window.innerHeight > window.innerWidth
  )

  useEffect(() => {
    const onResize = () => {
      setIsPortraitPhone(window.innerWidth < 768 && window.innerHeight > window.innerWidth)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const handleClose = useCallback(() => {
    if (playerMode !== 'diving') {
      setPlayerMode?.('exploring')
    }
    closePanel?.()
  }, [playerMode, setPlayerMode, closePanel])

  useEffect(() => {
    if (!activePanel) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        handleClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activePanel, handleClose])

  if (!activePanel) return null

  const meta = PANEL_TITLES[activePanel.type] || { badge: 'Portfolio', title: 'Details' }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={handleClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 40,
        background: 'rgba(18, 28, 34, 0.54)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: isPortraitPhone ? 'center' : 'flex-end',
        alignItems: isPortraitPhone ? 'flex-end' : 'stretch',
        padding: isPortraitPhone
          ? '12px 0 0'
          : 'max(8px, env(safe-area-inset-top, 8px)) max(8px, env(safe-area-inset-right, 8px)) max(8px, env(safe-area-inset-bottom, 8px)) max(8px, env(safe-area-inset-left, 8px))',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isPortraitPhone ? '100%' : 'min(540px, 100%)',
          maxHeight: isPortraitPhone ? '84dvh' : '100%',
          background: THEME.parchment,
          color: THEME.slate,
          border: `2px solid ${THEME.gold}`,
          borderRadius: isPortraitPhone ? '20px 20px 0 0' : '18px',
          paddingBottom: isPortraitPhone ? 'env(safe-area-inset-bottom, 0px)' : 0,
          boxShadow: '0 22px 60px rgba(10, 18, 24, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '16px 20px',
            background: THEME.slate,
            color: THEME.parchment,
            borderBottom: `2px solid ${THEME.gold}`,
          }}
        >
          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: THEME.gold }}>
              {meta.badge}
            </div>
            <h2 style={{ margin: '2px 0 0', fontSize: '20px', fontWeight: 800 }}>{meta.title}</h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close panel"
            style={{
              cursor: 'pointer',
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'rgba(251, 244, 228, 0.12)',
              color: THEME.parchment,
              border: '1px solid rgba(232, 184, 75, 0.45)',
              fontSize: '20px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            padding: '18px 20px 22px',
            overflowY: 'auto',
            flex: 1,
          }}
        >
          {activePanel.type === 'about' && <AboutPanelContent />}
          {activePanel.type === 'contact' && <ContactPanelContent />}
          {activePanel.type === 'project' && (
            <ProjectPanelContent
              projectId={activePanel.projectId}
              onSelectProject={(id) => openPanel?.('project', id)}
            />
          )}
          {activePanel.type === 'skills' && <SkillsPanelContent />}
          {activePanel.type === 'experience' && <ExperiencePanelContent />}
        </div>
      </div>
    </div>
  )
}

export default PortfolioDrawer
