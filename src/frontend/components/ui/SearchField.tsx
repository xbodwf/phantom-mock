import { Box, InputBase, IconButton } from '@mui/material';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles';
import { Search, X } from 'lucide-react';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onClear?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
  size?: 'medium' | 'small';
  sx?: SxProps<Theme>;
}

/**
 * MD3 pill search bar matching Modrift: tonal container without borders.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  onClear,
  onKeyDown,
  autoFocus,
  size = 'medium',
  sx,
}: SearchFieldProps) {
  const theme = useTheme();
  const pill = size === 'small' ? 40 : 48;

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        height: pill,
        px: size === 'small' ? 1.75 : 2.25,
        borderRadius: `${pill / 2}px`,
        backgroundColor: 'surfaceContainerHigh',
        transition: (th) => th.transitions.create('background-color'),
        '&:focus-within': { backgroundColor: 'surfaceContainerHighest' },
        '@media (hover: hover)': {
          '&:hover:not(:focus-within)': { backgroundColor: 'surfaceContainerHighest' },
        },
        ...sx,
      }}
    >
      <Search
        size={size === 'small' ? 17 : 19}
        color={theme.palette.onSurfaceVariant}
        style={{ flexShrink: 0 }}
      />
      <InputBase
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoFocus={autoFocus}
        fullWidth
        sx={{
          flex: 1,
          color: theme.palette.text.primary,
          '& .MuiInputBase-input': {
            fontSize: size === 'small' ? '0.9rem' : '0.98rem',
            py: 0.75,
            '&::placeholder': { color: theme.palette.onSurfaceVariant, opacity: 1 },
          },
        }}
      />
      {value && onClear && (
        <IconButton size="small" onClick={onClear} sx={{ flexShrink: 0, width: 28, height: 28 }}>
          <X size={15} />
        </IconButton>
      )}
    </Box>
  );
}
