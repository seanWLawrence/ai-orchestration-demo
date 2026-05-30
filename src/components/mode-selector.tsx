"use client";

import type { SessionSetupInput } from '../lib/validation';

export type ModeSelectorProps = {
  value: SessionSetupInput['mode'];
  onChange: (value: SessionSetupInput['mode']) => void;
};

const modes = [
  { value: 'behavioral', label: 'Behavioral' },
  { value: 'technical', label: 'Technical' },
  { value: 'system-design', label: 'System Design / Architecture' },
  { value: 'project-deep-dive', label: 'Project Deep Dive' },
  { value: 'mixed', label: 'Mixed' },
] as const;

export function ModeSelector({ value, onChange }: ModeSelectorProps) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <label style={{ fontSize: 14, color: '#cbd5e1' }}>Interview mode</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {modes.map((mode) => {
          const active = mode.value === value;
          return (
            <button
              key={mode.value}
              type="button"
              onClick={() => onChange(mode.value)}
              style={{
                border: '1px solid ' + (active ? '#60a5fa' : 'rgba(255,255,255,0.12)'),
                background: active ? 'rgba(37,99,235,0.18)' : 'rgba(255,255,255,0.04)',
                color: '#e5e7eb',
                borderRadius: 999,
                padding: '0.75rem 1rem',
                cursor: 'pointer',
              }}
            >
              {mode.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
