import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  AppBar,
  Toolbar,
  Drawer,
  List,
  ListItemButton,
  ListItemText,
  Divider,
  Paper,
  Stack,
  Chip,
  useTheme,
  useMediaQuery,
  IconButton,
  Button,
} from '@mui/material';
import { Menu as MenuIcon, X as CloseIcon, ExternalLink, Copy, Check, ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { copyToClipboard } from '../utils/clipboard';

const DRAWER_WIDTH = 264;

interface DocSection {
  id: string;
  titleKey: string;
  subsections?: { id: string; titleKey: string }[];
}

const docSections: DocSection[] = [
  {
    id: 'overview',
    titleKey: 'docs.overview',
  },
  {
    id: 'models',
    titleKey: 'docs.modelsApi',
    subsections: [
      { id: 'list-models', titleKey: 'docs.listModels' },
      { id: 'create-completion', titleKey: 'docs.createCompletion' },
    ],
  },
  {
    id: 'actions',
    titleKey: 'docs.actionsApi',
    subsections: [
      { id: 'list-actions', titleKey: 'docs.listActions' },
      { id: 'call-action', titleKey: 'docs.callAction' },
    ],
  },
];

function MethodBadge({ method }: { method: string }) {
  const colors: Record<string, 'success' | 'info' | 'warning' | 'error'> = {
    GET: 'success',
    POST: 'info',
    PUT: 'warning',
    DELETE: 'error',
  };
  return <Chip label={method} size="small" color={colors[method] || 'default'} variant="outlined" />;
}

function CodeBlock({ code }: { code: string }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    copyToClipboard(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  return (
    <Paper
      elevation={0}
      sx={{
        position: 'relative',
        p: 2,
        pr: 6,
        backgroundColor: theme.palette.surfaceContainer,
        border: `1px solid ${theme.palette.outlineVariant}`,
        borderRadius: 3,
        overflow: 'auto',
        my: 2,
        maxWidth: '100%',
      }}
    >
      <IconButton
        size="small"
        onClick={handleCopy}
        sx={{ position: 'absolute', top: 8, right: 8 }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
      </IconButton>
      <Box
        component="code"
        sx={{
          fontFamily: 'monospace',
          fontSize: '0.8125rem',
          lineHeight: 1.6,
          color: theme.palette.text.primary,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          display: 'block',
        }}
      >
        {code}
      </Box>
    </Paper>
  );
}

function DocContent({ sectionId, baseUrl, t }: { sectionId: string; baseUrl: string; t: any }) {
  const theme = useTheme();

  const renderSection = () => {
    switch (sectionId) {
      case 'overview':
        return (
          <Box>
            <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700 }}>
              {t('docs.apiDocumentation')}
            </Typography>
            <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
              {t('docs.welcome')}
            </Typography>

            <Box
              sx={{
                mb: 4,
                p: 2.5,
                backgroundColor: theme.palette.surfaceContainerLow,
                border: `1px solid ${theme.palette.outlineVariant}`,
                borderRadius: 3,
              }}
            >
              <Typography
                variant="h6"
                sx={{ mb: 1, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}
              >
                <ExternalLink size={18} />
                {t('docs.externalDocumentation')}
              </Typography>
              <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
                {t('docs.externalDocsDescription')}
              </Typography>
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {[
                  { label: 'Feishu Docs', url: 'https://www.feishu.cn/' },
                  { label: 'GitHub Docs', url: 'https://docs.github.com/' },
                  { label: 'OpenAI API Docs', url: 'https://platform.openai.com/docs/api-reference' },
                  { label: 'Anthropic API Docs', url: 'https://docs.anthropic.com/en/api/getting-started' },
                ].map((item) => (
                  <Button
                    key={item.label}
                    variant="outlined"
                    size="small"
                    startIcon={<ExternalLink size={14} />}
                    onClick={() => window.open(item.url, '_blank')}
                  >
                    {item.label}
                  </Button>
                ))}
              </Stack>
            </Box>

            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.baseUrl')}
            </Typography>
            <CodeBlock code={baseUrl} />
          </Box>
        );

      case 'models':
        return (
          <Box>
            <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700 }}>
              {t('docs.modelsApi')}
            </Typography>
            <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
              {t('docs.modelsApiDesc')}
            </Typography>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.availableEndpoints')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('docs.modelsEndpointsDesc')}
            </Typography>
          </Box>
        );

      case 'actions':
        return (
          <Box>
            <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700 }}>
              {t('docs.actionsApi')}
            </Typography>
            <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
              {t('docs.actionsApiDesc')}
            </Typography>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.availableEndpoints')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('docs.actionsEndpointsDesc')}
            </Typography>
          </Box>
        );

      case 'list-models':
        return (
          <Box>
            <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
              {t('docs.listModels')}
            </Typography>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
              <MethodBadge method="GET" />
              <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                {baseUrl}/models
              </Typography>
            </Stack>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.response')}
            </Typography>
            <CodeBlock
              code={`{
  "object": "list",
  "data": [
    {
      "id": "gpt-4",
      "object": "model",
      "owned_by": "openai",
      "permission": []
    }
  ]
}`}
            />
          </Box>
        );

      case 'create-completion':
        return (
          <Box>
            <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
              {t('docs.createCompletion')}
            </Typography>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
              <MethodBadge method="POST" />
              <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                {baseUrl}/chat/completions
              </Typography>
            </Stack>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.requestBody')}
            </Typography>
            <CodeBlock
              code={`{
  "model": "gpt-4",
  "messages": [
    {
      "role": "user",
      "content": "Hello!"
    }
  ],
  "temperature": 0.7,
  "max_tokens": 100
}`}
            />
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.response')}
            </Typography>
            <CodeBlock
              code={`{
  "id": "chatcmpl-123",
  "object": "chat.completion",
  "created": 1234567890,
  "model": "gpt-4",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hello! How can I help you?"
      },
      "finish_reason": "stop"
    }
  ]
}`}
            />
          </Box>
        );

      case 'list-actions':
        return (
          <Box>
            <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
              {t('docs.listActions')}
            </Typography>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
              <MethodBadge method="GET" />
              <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                {baseUrl}/actions/models
              </Typography>
            </Stack>
            <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
              {t('docs.listActionsDesc')}
            </Typography>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.response')}
            </Typography>
            <CodeBlock
              code={`{
  "object": "list",
  "data": [
    {
      "id": "action/my-action",
      "object": "model",
      "owned_by": "user_123",
      "permission": []
    }
  ]
}`}
            />
          </Box>
        );

      case 'call-action':
        return (
          <Box>
            <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>
              {t('docs.callAction')}
            </Typography>
            <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
              <MethodBadge method="POST" />
              <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                {baseUrl}/actions/completions
              </Typography>
            </Stack>
            <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
              {t('docs.callActionDesc')}
            </Typography>
            <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
              {t('docs.requestBody')}
            </Typography>
            <CodeBlock
              code={`{
  "model": "action/my-action",
  "messages": [
    {
      "role": "user",
      "content": "Execute this action"
    }
  ]
}`}
            />
          </Box>
        );

      default:
        return null;
    }
  };

  return <Box sx={{ flex: 1 }}>{renderSection()}</Box>;
}

export function DocsPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('overview');

  const baseUrl = useMemo(() => {
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    const port = window.location.port ? `:${window.location.port}` : '';
    return `${protocol}//${hostname}${port}/v1`;
  }, []);

  const handleSectionClick = (sectionId: string) => {
    setActiveSection(sectionId);
    if (isMobile) {
      setMobileDrawerOpen(false);
    }
  };

  const drawerContent = (
    <Box sx={{ p: 2 }}>
      <Typography variant="subtitle1" sx={{ mb: 1.5, px: 1, fontWeight: 700 }}>
        {t('docs.documentation')}
      </Typography>
      <Divider sx={{ mb: 1.5 }} />
      <List disablePadding>
        {docSections.map((section) => (
          <Box key={section.id} sx={{ mb: 0.5 }}>
            <ListItemButton
              selected={activeSection === section.id}
              onClick={() => handleSectionClick(section.id)}
            >
              <ListItemText
                primary={t(section.titleKey)}
                primaryTypographyProps={{ fontWeight: activeSection === section.id ? 600 : 500 }}
              />
            </ListItemButton>
            {section.subsections && (
              <List disablePadding sx={{ pl: 2, mt: 0.25 }}>
                {section.subsections.map((sub) => (
                  <ListItemButton
                    key={sub.id}
                    selected={activeSection === sub.id}
                    onClick={() => handleSectionClick(sub.id)}
                  >
                    <ListItemText
                      primary={t(sub.titleKey)}
                      primaryTypographyProps={{ fontSize: '0.875rem' }}
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </Box>
        ))}
      </List>
    </Box>
  );

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100dvh',
        backgroundColor: theme.palette.background.default,
      }}
    >
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          {isMobile && (
            <IconButton
              edge="start"
              color="inherit"
              onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
            >
              {mobileDrawerOpen ? <CloseIcon size={22} /> : <MenuIcon size={22} />}
            </IconButton>
          )}
          <Typography
            variant="h6"
            sx={{
              fontWeight: 700,
              color: 'primary.main',
              cursor: 'pointer',
              mr: 2,
            }}
            onClick={() => navigate('/')}
          >
            Phantom Mock
          </Typography>
          <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ArrowLeft size={15} />}
              onClick={() => navigate('/models')}
            >
              {t('nav.models', 'Models')}
            </Button>
            <LanguageSwitcher />
          </Box>
        </Toolbar>
      </AppBar>

      <Box sx={{ display: 'flex', flex: 1 }}>
        {!isMobile && (
          <Drawer
            variant="permanent"
            sx={{
              width: DRAWER_WIDTH,
              flexShrink: 0,
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH,
                boxSizing: 'border-box',
                backgroundColor: theme.palette.surfaceContainerLow,
                borderRight: `1px solid ${theme.palette.outlineVariant}`,
                top: 64,
                height: 'calc(100dvh - 64px)',
              },
            }}
          >
            {drawerContent}
          </Drawer>
        )}

        {isMobile && (
          <Drawer
            anchor="left"
            open={mobileDrawerOpen}
            onClose={() => setMobileDrawerOpen(false)}
            sx={{
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH,
                backgroundColor: theme.palette.surfaceContainerLow,
              },
            }}
          >
            {drawerContent}
          </Drawer>
        )}

        <Container maxWidth="md" sx={{ py: { xs: 3, sm: 4 }, flex: 1 }}>
          <DocContent sectionId={activeSection} baseUrl={baseUrl} t={t} />
        </Container>
      </Box>
    </Box>
  );
}
