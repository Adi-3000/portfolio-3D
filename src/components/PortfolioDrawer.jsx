import React, { useEffect, useCallback, useMemo, useRef, useState } from 'react'
import { useWorld } from '../context/WorldContext.jsx'
import { ABOUT_ME, CONTACT, PROJECTS, SKILLS, EXPERIENCE } from '../data/portfolioData.js'
import { playPanelClose } from '../utils/soundEffects.js'
import {
  getIslandBoundaryRadius,
  getTerrainElevation,
  PATH_POLYLINES,
  STREAM_CONTROL_POINTS,
} from '../models/world/IslandTerrain.jsx'

const THEME = {
  parchment: '#F4E6C6',
  parchmentDark: 'rgba(218, 189, 134, 0.44)',
  slate: '#2E2012',
  slateMuted: '#6B5236',
  gold: '#C9923B',
  goldDeep: '#8C5A1B',
  teal: '#1D7D89',
  tealDeep: '#14626D',
  border: 'rgba(138, 94, 43, 0.42)',
  headingFont: '"Cinzel", Georgia, "Times New Roman", serif',
  bodyFont: '"Crimson Pro", Georgia, "Times New Roman", serif',
}

function ScrollRoller({ position = 'top' }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        height: '22px',
        margin: '0 -12px',
        display: 'flex',
        alignItems: 'center',
        zIndex: 3,
        flexShrink: 0,
        filter:
          position === 'top'
            ? 'drop-shadow(0 6px 8px rgba(32, 18, 6, 0.36))'
            : 'drop-shadow(0 -4px 8px rgba(32, 18, 6, 0.28))',
      }}
    >
      {/* Left brass finial */}
      <div
        style={{
          width: '18px',
          height: '26px',
          borderRadius: '6px 2px 2px 6px',
          background: 'linear-gradient(180deg, #F5D47A 0%, #C68E2D 55%, #784F11 100%)',
          border: '1px solid #59380A',
          flexShrink: 0,
        }}
      />
      {/* Carved wooden roller bar */}
      <div
        style={{
          flex: 1,
          height: '20px',
          background: 'linear-gradient(180deg, #A3703F 0%, #754B24 46%, #452811 100%)',
          borderTop: '1px solid #C4935C',
          borderBottom: '1px solid #2C1808',
          boxShadow: 'inset 0 2px 3px rgba(255, 232, 188, 0.22)',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '4px 12px',
            borderTop: '1px solid rgba(255, 224, 170, 0.18)',
            borderBottom: '1px solid rgba(30, 14, 4, 0.35)',
          }}
        />
      </div>
      {/* Right brass finial */}
      <div
        style={{
          width: '18px',
          height: '26px',
          borderRadius: '2px 6px 6px 2px',
          background: 'linear-gradient(180deg, #F5D47A 0%, #C68E2D 55%, #784F11 100%)',
          border: '1px solid #59380A',
          flexShrink: 0,
        }}
      />
    </div>
  )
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

      {/* Resume Download & Quick Links */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
        <a
          href={about.resumeUrl || '/resume.pdf'}
          download="Aaditya_Raj_Resume.pdf"
          target="_blank"
          rel="noreferrer"
          style={{
            flex: '1 1 180px',
            minHeight: '44px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '10px',
            background: THEME.slate,
            color: '#FFF6E3',
            border: `2px solid ${THEME.gold}`,
            textDecoration: 'none',
            fontFamily: THEME.headingFont,
            fontWeight: 700,
            fontSize: '13px',
          }}
        >
          <span>Download Resume (PDF)</span>
        </a>
        {about.portfolioUrl && (
          <a
            href={about.portfolioUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              flex: '1 1 160px',
              minHeight: '44px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '10px 16px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.55)',
              color: THEME.slate,
              border: `1.5px solid ${THEME.border}`,
              textDecoration: 'none',
              fontFamily: THEME.headingFont,
              fontWeight: 700,
              fontSize: '13px',
            }}
          >
            <span>Live Portfolio ↗</span>
          </a>
        )}
      </div>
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
          { label: 'Portfolio Website', url: CONTACT.x },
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

const MAP_LANDMARKS = [
  { id: 'campfire', label: 'Campfire', x: 0, z: 2.3, color: '#D97724' },
  { id: 'cropfarm', label: 'Crop Farm', x: -10.45, z: 4.0, color: '#6E9A38' },
  { id: 'chickenfarm', label: 'Chicken Farm', x: 10.35, z: 1.4, color: '#C98A2C' },
  { id: 'shrine', label: 'Rune Shrine', x: -12.3, z: -10.4, color: '#2B8E9B' },
  { id: 'tower', label: 'Lookout Tower', x: 11.9, z: -11.6, color: '#946133' },
  { id: 'fishing', label: 'Fishing Pier', x: 8.2, z: 12.2, color: '#1D7D89' },
]

function WorldMapPanelContent() {
  const { playerPosRef, teleportToPoint, warpToZone } = useWorld()
  const svgRef = useRef(null)
  const [hoverCoords, setHoverCoords] = useState(null)

  // Sample exact island perimeter polygon for the cartographic SVG map
  const islandPathD = useMemo(() => {
    const pts = []
    const steps = 96
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2
      const r = getIslandBoundaryRadius(th)
      const x = 0.8 + r * Math.cos(th)
      const z = -0.6 + r * Math.sin(th)
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${z.toFixed(2)}`)
    }
    return `${pts.join(' ')} Z`
  }, [])

  const streamPathD = useMemo(() => {
    return STREAM_CONTROL_POINTS.map(
      ([x, z], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${z.toFixed(2)}`
    ).join(' ')
  }, [])

  const clientToWorld = useCallback((clientX, clientY) => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const nx = (clientX - rect.left) / rect.width
    const ny = (clientY - rect.top) / rect.height
    const wx = -27 + nx * 54
    const wz = -24 + ny * 48
    return { wx, wz }
  }, [])

  const handleMapClick = useCallback(
    (e) => {
      const pt = clientToWorld(e.clientX, e.clientY)
      if (!pt) return
      let { wx, wz } = pt

      // If clicked in South Cove water bay, snap onto the Fishing Pier deck
      if (wx > 2.3 && wz > 10.1) {
        playPanelClose()
        teleportToPoint?.(8.2, 12.2, 0)
        return
      }

      // Clamp safely inside island perimeter
      const dx = wx - 0.8
      const dz = wz + 0.6
      const th = Math.atan2(dz, dx)
      const maxR = Math.max(2, getIslandBoundaryRadius(th) - 1.1)
      const r = Math.hypot(dx, dz)
      if (r > maxR) {
        wx = 0.8 + (dx / r) * maxR
        wz = -0.6 + (dz / r) * maxR
      }

      const ev = getTerrainElevation(wx, wz)
      playPanelClose()
      teleportToPoint?.(wx, wz, Math.max(0, ev.y))
    },
    [clientToWorld, teleportToPoint]
  )

  const px = playerPosRef?.current?.x ?? 0
  const pz = playerPosRef?.current?.z ?? 2.3

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <p style={{ margin: 0, fontSize: '14px', color: THEME.slateMuted }}>
        Click <strong>anywhere on the parchment island</strong> or tap a landmark seal below to teleport instantly.
      </p>

      <div
        style={{
          position: 'relative',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1.5px solid rgba(138, 94, 43, 0.5)',
          background: 'radial-gradient(circle at 50% 45%, #F6E9C9 0%, #E7CFA1 100%)',
          boxShadow: 'inset 0 0 24px rgba(120, 78, 30, 0.22)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox="-27 -24 54 48"
          onClick={handleMapClick}
          onMouseMove={(e) => setHoverCoords(clientToWorld(e.clientX, e.clientY))}
          onMouseLeave={() => setHoverCoords(null)}
          style={{ width: '100%', height: 'auto', display: 'block', cursor: 'crosshair' }}
        >
          {/* Subtle cartographic grid lines */}
          {[-15, 0, 15].map((g) => (
            <React.Fragment key={g}>
              <line x1={g} y1={-24} x2={g} y2={24} stroke="rgba(125, 86, 40, 0.14)" strokeWidth="0.18" />
              <line x1={-27} y1={g} x2={27} y2={g} stroke="rgba(125, 86, 40, 0.14)" strokeWidth="0.18" />
            </React.Fragment>
          ))}

          {/* South Cove Ocean Bay */}
          <rect
            x="2.4"
            y="10.2"
            width="14.8"
            height="11.8"
            rx="1.0"
            fill="rgba(48, 168, 190, 0.34)"
            stroke="rgba(36, 120, 140, 0.55)"
            strokeWidth="0.35"
          />

          {/* Island landmass */}
          <path
            d={islandPathD}
            fill="rgba(156, 186, 102, 0.48)"
            stroke="#6C4A24"
            strokeWidth="0.55"
            strokeLinejoin="round"
          />

          {/* NE High Ridge & NW Terrace contour rings */}
          <circle cx="13.2" cy="-13.0" r="5.2" fill="rgba(124, 156, 76, 0.28)" stroke="rgba(108, 74, 36, 0.35)" strokeWidth="0.25" strokeDasharray="0.9 0.7" />
          <rect x="-17.2" y="-16.7" width="8.4" height="8.4" rx="1.6" fill="rgba(124, 156, 76, 0.24)" stroke="rgba(108, 74, 36, 0.32)" strokeWidth="0.25" strokeDasharray="0.9 0.7" />

          {/* Dashed ink cobblestone paths */}
          {PATH_POLYLINES.map((poly, idx) => (
            <path
              key={`p-${idx}`}
              d={poly.map(([x, z], i) => `${i === 0 ? 'M' : 'L'}${x},${z}`).join(' ')}
              fill="none"
              stroke="#7E572C"
              strokeWidth="0.7"
              strokeDasharray="1.1 0.8"
              strokeLinecap="round"
            />
          ))}

          {/* Meandering stream */}
          <path
            d={streamPathD}
            fill="none"
            stroke="#2E9FB5"
            strokeWidth="1.05"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.75"
          />

          {/* Pier wooden dock */}
          <rect x="7.0" y="10.5" width="2.4" height="4.8" rx="0.25" fill="#9E6B3B" stroke="#5A3718" strokeWidth="0.25" />

          {/* Hover reticle */}
          {hoverCoords && (
            <circle
              cx={hoverCoords.wx}
              cy={hoverCoords.wz}
              r="1.1"
              fill="none"
              stroke="#8C5A1B"
              strokeWidth="0.28"
              strokeDasharray="0.5 0.4"
            />
          )}

          {/* Landmark pins */}
          {MAP_LANDMARKS.map((lm) => (
            <g
              key={lm.id}
              onClick={(e) => {
                e.stopPropagation()
                playPanelClose()
                warpToZone?.(lm.id)
              }}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={lm.x} cy={lm.z} r="1.45" fill={lm.color} stroke="#FFF6DF" strokeWidth="0.35" />
              <text
                x={lm.x}
                y={lm.z - 2.05}
                textAnchor="middle"
                fill="#2E2012"
                fontSize="1.85"
                fontWeight="700"
                fontFamily="Cinzel, Georgia, serif"
              >
                {lm.label}
              </text>
            </g>
          ))}

          {/* Live Player "You" Marker */}
          <g>
            <circle cx={px} cy={pz} r="1.65" fill="rgba(220, 68, 55, 0.25)" />
            <circle cx={px} cy={pz} r="0.85" fill="#C93A2B" stroke="#FFF9EE" strokeWidth="0.3" />
          </g>

          {/* Compass Rose (Top-Right) */}
          <g transform="translate(22, -19)">
            <circle cx="0" cy="0" r="2.7" fill="rgba(246, 232, 198, 0.72)" stroke="#7A5226" strokeWidth="0.25" />
            <polygon points="0,-2.3 0.55,0 -0.55,0" fill="#8C2F23" />
            <polygon points="0,2.3 0.55,0 -0.55,0" fill="#6B5236" />
            <polygon points="2.3,0 0,0.45 0,-0.45" fill="#6B5236" />
            <polygon points="-2.3,0 0,0.45 0,-0.45" fill="#6B5236" />
            <text x="0" y="-2.9" textAnchor="middle" fill="#5A3918" fontSize="1.6" fontWeight="800">N</text>
          </g>
        </svg>
      </div>

      {/* Quick Landmark Teleport Buttons */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {MAP_LANDMARKS.map((lm) => (
          <button
            key={lm.id}
            type="button"
            onClick={() => {
              playPanelClose()
              warpToZone?.(lm.id)
            }}
            style={{
              padding: '6px 11px',
              borderRadius: '999px',
              border: `1px solid ${THEME.border}`,
              background: 'rgba(255, 250, 236, 0.85)',
              color: THEME.slate,
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: lm.color }} />
            {lm.label}
          </button>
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
  worldmap: { badge: 'Cartographer Scroll', title: 'Island Map & Warp' },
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
    playPanelClose()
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
        fontFamily: THEME.bodyFont,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isPortraitPhone ? '100%' : 'min(540px, 100%)',
          maxHeight: isPortraitPhone ? '85dvh' : '100%',
          padding: isPortraitPhone ? '0 12px env(safe-area-inset-bottom, 0px)' : '0 12px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          transformOrigin: 'top center',
          animation: 'scrollUnroll 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Top Wooden & Brass Scroll Roller */}
        <ScrollRoller position="top" />

        {/* Aged Parchment Sheet */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            background:
              'linear-gradient(180deg, #E8D2A4 0%, #F7EBCD 10%, #F4E6C6 88%, #E5CA98 100%)',
            color: THEME.slate,
            borderLeft: '2px solid #9B6E34',
            borderRight: '2px solid #9B6E34',
            boxShadow:
              'inset 0 18px 22px -14px rgba(84, 52, 18, 0.34), inset 0 -18px 22px -14px rgba(84, 52, 18, 0.34), 0 22px 54px rgba(14, 10, 4, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Antique Scroll Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '14px 20px 12px',
              borderBottom: '1.5px double rgba(138, 94, 43, 0.58)',
              background: 'rgba(184, 141, 76, 0.1)',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: THEME.headingFont,
                  textTransform: 'uppercase',
                  letterSpacing: '0.14em',
                  color: THEME.goldDeep,
                }}
              >
                {meta.badge}
              </div>
              <h2
                style={{
                  margin: '2px 0 0',
                  fontSize: '22px',
                  fontWeight: 800,
                  fontFamily: THEME.headingFont,
                  color: THEME.slate,
                  letterSpacing: '0.03em',
                }}
              >
                {meta.title}
              </h2>
            </div>

            {/* Crimson Wax-Seal Close Button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close scroll"
              style={{
                cursor: 'pointer',
                width: '44px',
                height: '44px',
                borderRadius: '999px',
                background: 'radial-gradient(circle at 35% 30%, #C13E31 0%, #7E1D16 78%)',
                color: '#FFF6E3',
                border: '2px solid #DFB15B',
                boxShadow: '0 4px 10px rgba(68, 22, 12, 0.34)',
                fontSize: '20px',
                fontWeight: 700,
                fontFamily: THEME.headingFont,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>

          {/* Scrollable Parchment Content */}
          <div
            style={{
              padding: '16px 20px 20px',
              overflowY: 'auto',
              flex: 1,
              fontSize: '15.5px',
              lineHeight: 1.55,
            }}
          >
            <div
              style={{
                border: '1px solid rgba(138, 94, 43, 0.28)',
                borderRadius: '6px',
                padding: '14px',
                background: 'rgba(255, 250, 236, 0.32)',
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
              {activePanel.type === 'worldmap' && <WorldMapPanelContent />}
            </div>
          </div>
        </div>

        {/* Bottom Wooden & Brass Scroll Roller */}
        <ScrollRoller position="bottom" />
      </div>
    </div>
  )
}

export default PortfolioDrawer
