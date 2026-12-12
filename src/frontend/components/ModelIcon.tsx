import { useState } from 'react';
import { Box } from '@mui/material';

interface ModelIconProps {
  modelId?: string;
  icon?: string;
  apiType?: string;
  size?: number;
}

function getBrandInfo(modelId = '', apiType = '') {
  const id = modelId.toLowerCase();
  const type = apiType.toLowerCase();

  if (id.includes('gemini') || id.includes('gemma') || id.includes('vertex') || type === 'google') {
    return { kind: 'gemini', bg: '#1a73e81a', fg: '#4f8df9', label: 'G' };
  }
  if (id.includes('claude') || id.includes('anthropic') || type === 'anthropic') {
    return { kind: 'anthropic', bg: '#d977061a', fg: '#e58e26', label: 'A' };
  }
  if (id.includes('deepseek')) {
    return { kind: 'deepseek', bg: '#4f46e51a', fg: '#6366f1', label: 'D' };
  }
  if (id.includes('gpt') || id.includes('o1') || id.includes('o3') || id.includes('o4') || type === 'openai') {
    return { kind: 'openai', bg: '#10b9811a', fg: '#10b981', label: 'O' };
  }
  if (id.includes('qwen') || id.includes('qwq')) {
    return { kind: 'qwen', bg: '#7c3aed1a', fg: '#8b5cf6', label: 'Q' };
  }
  if (id.includes('grok')) {
    return { kind: 'grok', bg: '#64748b1a', fg: '#94a3b8', label: 'X' };
  }
  return {
    kind: 'default',
    bg: '#6366f11a',
    fg: '#6366f1',
    label: (modelId.trim()[0] || 'M').toUpperCase(),
  };
}

export function ModelIcon({ modelId = '', icon, apiType = '', size = 20 }: ModelIconProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (icon && !imgFailed) {
    return (
      <Box
        component="img"
        src={icon}
        alt={modelId}
        onError={() => setImgFailed(true)}
        sx={{
          width: size,
          height: size,
          borderRadius: size >= 32 ? '10px' : '6px',
          objectFit: 'cover',
          flexShrink: 0,
        }}
      />
    );
  }

  const brand = getBrandInfo(modelId, apiType);
  const iconSize = Math.round(size * 0.65);

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: size >= 32 ? '10px' : '6px',
        bgcolor: brand.bg,
        color: brand.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {brand.kind === 'gemini' ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z" />
        </svg>
      ) : brand.kind === 'anthropic' ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15.5 19L10.5 5H8L3 19" />
          <path d="M5 14H13.5" />
          <path d="M21 19L16 5" />
        </svg>
      ) : brand.kind === 'openai' ? (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4v16M4 12h16" />
        </svg>
      ) : (
        <Box
          component="span"
          sx={{
            fontSize: Math.max(10, Math.round(size * 0.48)),
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          {brand.label}
        </Box>
      )}
    </Box>
  );
}
