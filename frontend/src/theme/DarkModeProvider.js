import React, { createContext, useContext, useState, useEffect } from 'react';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

const DarkModeContext = createContext();

export const useDarkMode = () => useContext(DarkModeContext);

export const DarkModeProvider = ({ children }) => {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('darkMode_v2');
    return saved ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    localStorage.setItem('darkMode_v2', JSON.stringify(darkMode));
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode(!darkMode);

  // Obsidian + Champagne Gold + Smoked Liquid Glass palette (from reference)
  const gold = '#e8cfa9';
  const goldHover = '#f1dcc0';
  const glassBg = darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.75)';
  const glassBgStrong = darkMode ? 'rgba(24, 24, 26, 0.62)' : 'rgba(255, 255, 255, 0.85)';
  const glassBorder = darkMode ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)';
  const innerHighlight = darkMode
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -1px 0 rgba(255, 255, 255, 0.04)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.9)';

  const theme = createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: {
        main: darkMode ? gold : '#1d1d1f',
        light: darkMode ? goldHover : '#3a3a3c',
        dark: darkMode ? '#cfa978' : '#000000',
        contrastText: darkMode ? '#141414' : '#ffffff',
      },
      secondary: {
        main: darkMode ? '#b9a389' : '#6e6e73',
      },
      success: {
        main: '#6ec997',
      },
      error: {
        main: '#e57373',
      },
      warning: {
        main: gold,
      },
      info: {
        main: '#9eb7c7',
      },
      background: {
        default: darkMode ? '#0d0d0d' : '#f5f5f7',
        paper: darkMode ? '#151517' : '#ffffff',
      },
      text: {
        primary: darkMode ? '#f2eee8' : '#1d1d1f',
        secondary: darkMode ? 'rgba(242, 238, 232, 0.58)' : '#6e6e73',
      },
      divider: glassBorder,
    },
    typography: {
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif',
      h1: { fontWeight: 300, letterSpacing: '-0.03em', lineHeight: 1.08 },
      h2: { fontWeight: 300, letterSpacing: '-0.025em', lineHeight: 1.12 },
      h3: { fontWeight: 400, letterSpacing: '-0.02em', lineHeight: 1.2 },
      h4: { fontWeight: 400, letterSpacing: '-0.015em', lineHeight: 1.25 },
      h5: { fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.3 },
      h6: { fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.35 },
      body1: { fontSize: '0.9375rem', letterSpacing: '0.005em', lineHeight: 1.55 },
      body2: { fontSize: '0.84375rem', letterSpacing: '0.005em', lineHeight: 1.5 },
      button: { textTransform: 'none', fontWeight: 400, letterSpacing: '0.015em' },
    },
    shape: {
      borderRadius: 18,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            background: darkMode
              ? 'radial-gradient(ellipse 80% 60% at 50% 0%, #1c1b18 0%, #101010 55%, #090909 100%) fixed'
              : '#f5f5f7',
            color: darkMode ? '#f2eee8' : '#1d1d1f',
          },
          '*::-webkit-scrollbar': {
            width: '6px',
            height: '6px',
          },
          '*::-webkit-scrollbar-thumb': {
            background: darkMode ? 'rgba(232, 207, 169, 0.22)' : 'rgba(0,0,0,0.18)',
            borderRadius: '999px',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: glassBgStrong,
            backdropFilter: 'blur(24px) saturate(160%)',
            WebkitBackdropFilter: 'blur(24px) saturate(160%)',
            color: darkMode ? '#f2eee8' : '#1d1d1f',
            boxShadow: `${innerHighlight}, 0 8px 32px rgba(0, 0, 0, 0.35)`,
            borderBottom: `1px solid ${glassBorder}`,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: darkMode ? 'rgba(14, 14, 15, 0.84)' : '#fbfbfd',
            backdropFilter: 'blur(28px) saturate(160%)',
            WebkitBackdropFilter: 'blur(28px) saturate(160%)',
            borderRight: `1px solid ${glassBorder}`,
            backgroundImage: 'none',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            padding: '9px 22px',
            backdropFilter: 'blur(18px) saturate(160%)',
            WebkitBackdropFilter: 'blur(18px) saturate(160%)',
            transition: 'all 220ms cubic-bezier(0.25, 0.1, 0.25, 1)',
            boxShadow: 'none',
            '&:hover': {
              boxShadow: 'none',
              transform: 'translateY(-1px)',
            },
            '&:active': {
              transform: 'translateY(0) scale(0.98)',
            },
          },
          contained: {
            background: darkMode
              ? 'linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.04) 100%)'
              : '#1d1d1f',
            color: darkMode ? gold : '#ffffff',
            border: `1px solid ${darkMode ? 'rgba(232, 207, 169, 0.32)' : 'transparent'}`,
            boxShadow: `${innerHighlight}, 0 10px 28px rgba(0, 0, 0, 0.45)`,
            '&:hover': {
              background: darkMode
                ? 'linear-gradient(135deg, rgba(232,207,169,0.22) 0%, rgba(255,255,255,0.07) 100%)'
                : '#2c2c2e',
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.55)' : 'transparent',
              boxShadow: `${innerHighlight}, 0 14px 36px rgba(0, 0, 0, 0.55)`,
            },
          },
          outlined: {
            backgroundColor: glassBg,
            border: `1px solid ${glassBorder}`,
            color: darkMode ? '#f2eee8' : '#1d1d1f',
            boxShadow: innerHighlight,
            '&:hover': {
              backgroundColor: darkMode ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.04)',
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.42)' : 'rgba(0,0,0,0.2)',
            },
          },
          text: {
            color: darkMode ? gold : '#1d1d1f',
            '&:hover': {
              backgroundColor: darkMode ? 'rgba(232, 207, 169, 0.08)' : 'rgba(0,0,0,0.04)',
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.04)' : 'transparent',
            border: darkMode ? `1px solid rgba(255, 255, 255, 0.1)` : 'none',
            backdropFilter: darkMode ? 'blur(14px)' : 'none',
            transition: 'all 200ms ease',
            '&:hover': {
              backgroundColor: darkMode ? 'rgba(232, 207, 169, 0.14)' : 'rgba(0,0,0,0.05)',
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.35)' : 'transparent',
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: {
            width: 52,
            height: 30,
            padding: 0,
          },
          switchBase: {
            padding: 3,
            '&.Mui-checked': {
              transform: 'translateX(22px)',
              color: gold,
              '& + .MuiSwitch-track': {
                backgroundColor: 'rgba(232, 207, 169, 0.18)',
                border: '1px solid rgba(232, 207, 169, 0.45)',
                opacity: 1,
              },
            },
          },
          thumb: {
            width: 24,
            height: 24,
            background: 'radial-gradient(circle at 30% 30%, #f5e2c6 0%, #c9a675 100%)',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.5)',
          },
          track: {
            borderRadius: 999,
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
            border: `1px solid ${glassBorder}`,
            backdropFilter: 'blur(14px)',
            opacity: 1,
            boxShadow: innerHighlight,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 22,
            backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.04)' : '#ffffff',
            backdropFilter: darkMode ? 'blur(24px) saturate(160%)' : 'none',
            WebkitBackdropFilter: darkMode ? 'blur(24px) saturate(160%)' : 'none',
            border: `1px solid ${glassBorder}`,
            boxShadow: darkMode
              ? `${innerHighlight}, 0 16px 48px rgba(0, 0, 0, 0.5)`
              : '0 2px 16px rgba(0, 0, 0, 0.04)',
            backgroundImage: 'none',
            transition: 'transform 220ms ease, border-color 220ms ease, box-shadow 220ms ease',
            '&:hover': {
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.28)' : 'rgba(0,0,0,0.1)',
              boxShadow: darkMode
                ? `${innerHighlight}, 0 22px 60px rgba(0, 0, 0, 0.65)`
                : '0 8px 28px rgba(0, 0, 0, 0.08)',
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: darkMode ? 'rgba(22, 22, 24, 0.78)' : '#ffffff',
            backdropFilter: darkMode ? 'blur(24px) saturate(160%)' : 'none',
            WebkitBackdropFilter: darkMode ? 'blur(24px) saturate(160%)' : 'none',
            border: `1px solid ${glassBorder}`,
          },
          elevation1: {
            boxShadow: darkMode
              ? `${innerHighlight}, 0 10px 32px rgba(0, 0, 0, 0.45)`
              : '0 2px 12px rgba(0, 0, 0, 0.04)',
          },
          elevation4: {
            boxShadow: darkMode
              ? `${innerHighlight}, 0 24px 72px rgba(0, 0, 0, 0.7)`
              : '0 20px 60px rgba(0, 0, 0, 0.08)',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.04)' : '#fbfbfd',
            backdropFilter: 'blur(16px)',
            boxShadow: innerHighlight,
            '&.Mui-focused': {
              backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.07)' : '#ffffff',
              boxShadow: darkMode
                ? `${innerHighlight}, 0 0 0 3px rgba(232, 207, 169, 0.22)`
                : '0 0 0 3px rgba(0, 0, 0, 0.08)',
            },
          },
          notchedOutline: {
            borderColor: glassBorder,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            backgroundColor: glassBg,
            backdropFilter: 'blur(14px)',
            border: `1px solid ${glassBorder}`,
            boxShadow: innerHighlight,
            fontWeight: 400,
            letterSpacing: '0.02em',
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 500,
            fontSize: '0.72rem',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: darkMode ? gold : '#6e6e73',
            borderBottom: `1px solid ${glassBorder}`,
            backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.02)' : 'transparent',
          },
          body: {
            borderBottom: `1px solid ${darkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0,0,0,0.06)'}`,
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            margin: '4px 10px',
            border: '1px solid transparent',
            transition: 'all 200ms ease',
            '&:hover': {
              backgroundColor: darkMode ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0,0,0,0.04)',
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.2)' : 'transparent',
            },
            '&.Mui-selected': {
              backgroundColor: darkMode ? 'rgba(232, 207, 169, 0.12)' : 'rgba(0,0,0,0.06)',
              borderColor: darkMode ? 'rgba(232, 207, 169, 0.35)' : 'transparent',
              color: darkMode ? gold : '#1d1d1f',
              boxShadow: innerHighlight,
            },
          },
        },
      },
    },
  });

  return (
    <DarkModeContext.Provider value={{ darkMode, toggleDarkMode }}>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </MuiThemeProvider>
    </DarkModeContext.Provider>
  );
};
