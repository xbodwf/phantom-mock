import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  Chip,
  IconButton,
  Alert,
  Tooltip,
  Switch,
  FormControlLabel,
  InputAdornment,
  Tabs,
  Tab,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Edit2,
  Trash2,
  Plus,
  Key,
  RefreshCw,
  Copy,
  CheckCircle,
  XCircle,
  Wifi,
  WifiOff,
  Users,
  Cpu,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { SearchField } from '../components/ui/SearchField';
import { copyToClipboard } from '../utils/clipboard';
import axios from 'axios';
import type { Node, NodeGroup } from '../types';

interface NodeStatus {
  id: string;
  enabled: boolean;
  status: 'offline' | 'online';
  lastSeenAt?: number;
  tokenVersion: number;
  connected: boolean;
}

interface NodeToken {
  nodeId: string;
  tokenVersion: number;
  token: string;
}

export function AdminNodesPage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { user, token } = useAuth();
  const { t } = useTranslation();

  const [nodes, setNodes] = useState<Node[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchText, setSearchText] = useState('');

  // Node dialog
  const [showNodeDialog, setShowNodeDialog] = useState(false);
  const [editingNode, setEditingNode] = useState<Node | null>(null);
  const [nodeForm, setNodeForm] = useState({
    id: '',
    name: '',
    description: '',
    enabled: true,
    capabilities: '',
    tags: '',
  });

  // Token dialog
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [tokenData, setTokenData] = useState<NodeToken | null>(null);
  const [rotatingToken, setRotatingToken] = useState(false);

  // Status map
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>({});

  // Tabs: 0 = Nodes, 1 = Node Groups
  const [tab, setTab] = useState(0);

  // Node Groups
  const [nodeGroups, setNodeGroups] = useState<NodeGroup[]>([]);
  const [showGroupDialog, setShowGroupDialog] = useState(false);
  const [editingGroup, setEditingGroup] = useState<NodeGroup | null>(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    description: '',
    schedule: 'round-robin' as 'round-robin' | 'random' | 'priority',
    nodeIds: [] as string[],
    enabled: true,
  });

  useEffect(() => {
    if (!user || !token || user.role !== 'admin') {
      navigate('/login');
      return;
    }
    fetchNodes();
    fetchNodeGroups();
  }, [user, token, navigate]);

  const fetchNodeGroups = async () => {
    try {
      const response = await axios.get('/api/admin/node-groups', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNodeGroups(response.data.nodeGroups || []);
    } catch (err: any) {
      console.error('Failed to fetch node groups:', err);
    }
  };

  const fetchNodes = async () => {
    try {
      const response = await axios.get('/api/admin/nodes', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const nodeList = response.data.nodes || [];
      setNodes(nodeList);
      for (const node of nodeList) {
        fetchNodeStatus(node.id);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || t('errors.failedToLoad'));
    } finally {
      setLoading(false);
    }
  };

  const fetchNodeStatus = async (nodeId: string) => {
    try {
      const response = await axios.get(`/api/admin/nodes/${nodeId}/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNodeStatuses((prev) => ({ ...prev, [nodeId]: response.data }));
    } catch {
      // ignore
    }
  };

  const handleCreateNode = () => {
    setEditingNode(null);
    setNodeForm({
      id: '',
      name: '',
      description: '',
      enabled: true,
      capabilities: '',
      tags: '',
    });
    setShowNodeDialog(true);
  };

  const handleEditNode = (node: Node) => {
    setEditingNode(node);
    setNodeForm({
      id: node.id,
      name: node.name,
      description: node.description || '',
      enabled: node.enabled,
      capabilities: (node.capabilities || []).join(', '),
      tags: (node.tags || []).join(', '),
    });
    setShowNodeDialog(true);
  };

  const handleSaveNode = async () => {
    if (!nodeForm.id || !nodeForm.name) {
      setError(t('nodes.validation.requiredFields'));
      return;
    }

    try {
      const payload = {
        id: nodeForm.id,
        name: nodeForm.name,
        description: nodeForm.description || undefined,
        enabled: nodeForm.enabled,
        capabilities: nodeForm.capabilities
          ? nodeForm.capabilities
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        tags: nodeForm.tags
          ? nodeForm.tags
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      };

      if (editingNode) {
        await axios.put(`/api/admin/nodes/${editingNode.id}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSuccess(t('nodes.updateSuccess'));
      } else {
        const response = await axios.post('/api/admin/nodes', payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const newNode = response.data;
        if (newNode.key) {
          setSuccess(`${t('nodes.createSuccess')} Key: ${newNode.key}`);
        } else {
          setSuccess(t('nodes.createSuccess'));
        }
      }
      setShowNodeDialog(false);
      await fetchNodes();
    } catch (err: any) {
      setError(err.response?.data?.error || t('errors.failedToCreate'));
    }
  };

  const handleDeleteNode = async (id: string) => {
    if (!confirm(t('nodes.confirmDelete'))) return;

    try {
      await axios.delete(`/api/admin/nodes/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSuccess(t('nodes.deleteSuccess'));
      await fetchNodes();
    } catch (err: any) {
      setError(err.response?.data?.error || t('errors.failedToDelete'));
    }
  };

  const handleIssueToken = async (nodeId: string, rotate: boolean = false) => {
    setRotatingToken(true);
    try {
      const response = await axios.post(
        `/api/admin/nodes/${nodeId}/token`,
        { rotate },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setTokenData(response.data);
      setShowTokenDialog(true);
      await fetchNodes();
    } catch (err: any) {
      setError(err.response?.data?.error || t('nodes.token.failed'));
    } finally {
      setRotatingToken(false);
    }
  };

  const handleCreateGroup = () => {
    setEditingGroup(null);
    setGroupForm({
      name: '',
      description: '',
      schedule: 'round-robin',
      nodeIds: [],
      enabled: true,
    });
    setShowGroupDialog(true);
  };

  const handleEditGroup = (group: NodeGroup) => {
    setEditingGroup(group);
    setGroupForm({
      name: group.name,
      description: group.description || '',
      schedule: group.schedule,
      nodeIds: [...group.nodeIds],
      enabled: group.enabled,
    });
    setShowGroupDialog(true);
  };

  const handleSaveGroup = async () => {
    if (!groupForm.name) {
      setError(t('nodes.group.validation.name'));
      return;
    }
    try {
      const payload = {
        name: groupForm.name,
        description: groupForm.description || undefined,
        schedule: groupForm.schedule,
        nodeIds: groupForm.nodeIds,
        enabled: groupForm.enabled,
      };
      if (editingGroup) {
        await axios.put(`/api/admin/node-groups/${editingGroup.id}`, payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSuccess(t('nodes.group.updateSuccess'));
      } else {
        await axios.post('/api/admin/node-groups', payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSuccess(t('nodes.group.createSuccess'));
      }
      setShowGroupDialog(false);
      await fetchNodeGroups();
    } catch (err: any) {
      setError(err.response?.data?.error || t('errors.failedToCreate'));
    }
  };

  const handleDeleteGroup = async (id: string) => {
    if (!confirm(t('nodes.group.confirmDelete'))) return;
    try {
      await axios.delete(`/api/admin/node-groups/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSuccess(t('nodes.group.deleteSuccess'));
      await fetchNodeGroups();
    } catch (err: any) {
      setError(err.response?.data?.error || t('errors.failedToDelete'));
    }
  };

  const toggleNodeInGroup = (nodeId: string) => {
    setGroupForm((prev) => {
      const has = prev.nodeIds.includes(nodeId);
      return {
        ...prev,
        nodeIds: has ? prev.nodeIds.filter((id) => id !== nodeId) : [...prev.nodeIds, nodeId],
      };
    });
  };

  const copyToken = () => {
    if (tokenData?.token) {
      copyToClipboard(tokenData.token)
        .then(() => setSuccess(t('common.copied')))
        .catch(() => {});
    }
  };

  const filteredNodes = nodes.filter(
    (n) =>
      n.name.toLowerCase().includes(searchText.toLowerCase()) ||
      n.id.toLowerCase().includes(searchText.toLowerCase())
  );

  const onlineNodes = nodes.filter((n) => nodeStatuses[n.id]?.connected).length;

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Box>
      <PageHeader
        title={t('nodes.title')}
        subtitle={t('nodes.description')}
        actions={
          <Button
            variant="contained"
            startIcon={<Plus size={18} />}
            onClick={tab === 0 ? handleCreateNode : handleCreateGroup}
          >
            {tab === 0 ? t('nodes.createButton') : t('nodes.group.createButton')}
          </Button>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3, borderRadius: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 3, borderRadius: 3 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard label={t('nodes.tab.nodes')} value={nodes.length} icon={<Cpu size={20} />} />
        <StatCard label={t('nodes.connected')} value={onlineNodes} icon={<Wifi size={20} />} />
        <StatCard label={t('nodes.tab.groups')} value={nodeGroups.length} icon={<Users size={20} />} />
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'outlineVariant', mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab icon={<Wifi size={16} />} iconPosition="start" label={t('nodes.tab.nodes')} />
          <Tab icon={<Users size={16} />} iconPosition="start" label={t('nodes.tab.groups')} />
        </Tabs>
      </Box>

      {/* Nodes Tab */}
      {tab === 0 && (
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Box sx={{ mb: 3 }}>
              <SearchField
                value={searchText}
                onChange={setSearchText}
                placeholder={t('common.search')}
                size="small"
              />
            </Box>

            {filteredNodes.length === 0 ? (
              <Typography sx={{ textAlign: 'center', py: 5, color: 'text.secondary' }}>
                {t('nodes.noNodes')}
              </Typography>
            ) : isMobile ? (
              <Stack spacing={1.5}>
                {filteredNodes.map((node) => {
                  const status = nodeStatuses[node.id];
                  const isConnected = status?.connected || false;
                  return (
                    <Box
                      key={node.id}
                      sx={{
                        p: 2,
                        borderRadius: 3,
                        backgroundColor: theme.palette.surfaceContainer,
                        border: `1px solid ${theme.palette.outlineVariant}`,
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                          {node.name}
                        </Typography>
                        <Stack direction="row" spacing={0.75}>
                          <Chip
                            label={node.enabled ? t('common.active') : t('common.disabled')}
                            size="small"
                            color={node.enabled ? 'success' : 'error'}
                          />
                          <Chip
                            icon={isConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
                            label={isConnected ? t('nodes.connected') : t('nodes.disconnected')}
                            size="small"
                            color={isConnected ? 'success' : 'default'}
                            variant="outlined"
                          />
                        </Stack>
                      </Stack>

                      <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary', display: 'block', mb: 1 }}>
                        ID: {node.id}
                      </Typography>

                      {(node.capabilities || []).length > 0 && (
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                          {(node.capabilities || []).map((cap) => (
                            <Chip key={cap} label={cap} size="small" variant="outlined" />
                          ))}
                        </Stack>
                      )}

                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                        <Typography variant="caption" color="text.secondary">
                          {node.lastSeenAt ? new Date(node.lastSeenAt).toLocaleString() : t('common.never')}
                        </Typography>
                        <Stack direction="row" spacing={0.5}>
                          <IconButton size="small" onClick={() => handleIssueToken(node.id, false)} disabled={rotatingToken}>
                            <Key size={16} />
                          </IconButton>
                          <IconButton size="small" onClick={() => handleIssueToken(node.id, true)} disabled={rotatingToken}>
                            <RefreshCw size={16} />
                          </IconButton>
                          <IconButton size="small" onClick={() => handleEditNode(node)}>
                            <Edit2 size={16} />
                          </IconButton>
                          <IconButton size="small" color="error" onClick={() => handleDeleteNode(node.id)}>
                            <Trash2 size={16} />
                          </IconButton>
                        </Stack>
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('common.name')}</TableCell>
                      <TableCell>{t('nodes.nodeId')}</TableCell>
                      <TableCell>{t('nodes.nodeKey')}</TableCell>
                      <TableCell>{t('common.status')}</TableCell>
                      <TableCell>{t('nodes.connectionStatus')}</TableCell>
                      <TableCell>{t('nodes.capabilities')}</TableCell>
                      <TableCell>{t('nodes.lastSeen')}</TableCell>
                      <TableCell align="right">{t('common.actions')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredNodes.map((node) => {
                      const status = nodeStatuses[node.id];
                      const isConnected = status?.connected || false;

                      return (
                        <TableRow key={node.id} hover>
                          <TableCell sx={{ fontWeight: 500 }}>{node.name}</TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.825rem' }}>
                            {node.id}
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              <Typography
                                variant="body2"
                                sx={{
                                  fontFamily: 'monospace',
                                  fontSize: '0.75rem',
                                  maxWidth: 180,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {node.key ? node.key : '-'}
                              </Typography>
                              {node.key && (
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    copyToClipboard(node.key!)
                                      .then(() => setSuccess(t('common.copied')))
                                      .catch(() => {});
                                  }}
                                >
                                  <Copy size={14} />
                                </IconButton>
                              )}
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={node.enabled ? t('common.active') : t('common.disabled')}
                              size="small"
                              color={node.enabled ? 'success' : 'error'}
                            />
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.75} alignItems="center">
                              {isConnected ? (
                                <>
                                  <Wifi size={15} color={theme.palette.success.main} />
                                  <Typography variant="body2" sx={{ color: 'success.main' }}>
                                    {t('nodes.connected')}
                                  </Typography>
                                </>
                              ) : (
                                <>
                                  <WifiOff size={15} color={theme.palette.error.main} />
                                  <Typography variant="body2" sx={{ color: 'error.main' }}>
                                    {t('nodes.disconnected')}
                                  </Typography>
                                </>
                              )}
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                              {(node.capabilities || []).slice(0, 3).map((cap) => (
                                <Chip key={cap} label={cap} size="small" variant="outlined" />
                              ))}
                              {(node.capabilities || []).length > 3 && (
                                <Chip
                                  label={`+${(node.capabilities || []).length - 3}`}
                                  size="small"
                                  variant="outlined"
                                />
                              )}
                            </Stack>
                          </TableCell>
                          <TableCell sx={{ color: 'text.secondary', fontSize: '0.825rem' }}>
                            {node.lastSeenAt ? new Date(node.lastSeenAt).toLocaleString() : t('common.never')}
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                              <Tooltip title={t('nodes.token.showToken')}>
                                <IconButton
                                  size="small"
                                  onClick={() => handleIssueToken(node.id, false)}
                                  disabled={rotatingToken}
                                >
                                  <Key size={16} />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={t('nodes.token.rotateToken')}>
                                <IconButton
                                  size="small"
                                  onClick={() => handleIssueToken(node.id, true)}
                                  disabled={rotatingToken}
                                >
                                  <RefreshCw size={16} />
                                </IconButton>
                              </Tooltip>
                              <IconButton size="small" onClick={() => handleEditNode(node)}>
                                <Edit2 size={16} />
                              </IconButton>
                              <IconButton size="small" color="error" onClick={() => handleDeleteNode(node.id)}>
                                <Trash2 size={16} />
                              </IconButton>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Node Groups Tab */}
      {tab === 1 && (
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            {nodeGroups.length === 0 ? (
              <Typography sx={{ textAlign: 'center', py: 5, color: 'text.secondary' }}>
                {t('nodes.group.noGroups')}
              </Typography>
            ) : isMobile ? (
              <Stack spacing={1.5}>
                {nodeGroups.map((group) => (
                  <Box
                    key={group.id}
                    sx={{
                      p: 2,
                      borderRadius: 3,
                      backgroundColor: theme.palette.surfaceContainer,
                      border: `1px solid ${theme.palette.outlineVariant}`,
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                        {group.name}
                      </Typography>
                      <Chip
                        label={group.enabled ? t('common.active') : t('common.disabled')}
                        size="small"
                        color={group.enabled ? 'success' : 'error'}
                      />
                    </Stack>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                      <Chip
                        label={group.schedule}
                        size="small"
                        variant="outlined"
                      />
                      {group.nodeIds.map((nid) => {
                        const n = nodes.find((nn) => nn.id === nid);
                        const connected = !!nodeStatuses[nid]?.connected;
                        return (
                          <Chip
                            key={nid}
                            label={n?.name || nid}
                            size="small"
                            color={connected ? 'success' : 'default'}
                            variant={connected ? 'filled' : 'outlined'}
                          />
                        );
                      })}
                    </Stack>
                    <Stack direction="row" justifyContent="flex-end" spacing={0.5}>
                      <IconButton size="small" onClick={() => handleEditGroup(group)}>
                        <Edit2 size={16} />
                      </IconButton>
                      <IconButton size="small" color="error" onClick={() => handleDeleteGroup(group.id)}>
                        <Trash2 size={16} />
                      </IconButton>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('common.name')}</TableCell>
                      <TableCell>{t('nodes.group.schedule')}</TableCell>
                      <TableCell>{t('nodes.group.nodes')}</TableCell>
                      <TableCell>{t('common.status')}</TableCell>
                      <TableCell align="right">{t('common.actions')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {nodeGroups.map((group) => (
                      <TableRow key={group.id} hover>
                        <TableCell sx={{ fontWeight: 500 }}>{group.name}</TableCell>
                        <TableCell>
                          <Chip label={group.schedule} size="small" variant="outlined" />
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                            {group.nodeIds.map((nid) => {
                              const n = nodes.find((nn) => nn.id === nid);
                              const connected = !!nodeStatuses[nid]?.connected;
                              return (
                                <Chip
                                  key={nid}
                                  label={n?.name || nid}
                                  size="small"
                                  color={connected ? 'success' : 'default'}
                                  variant={connected ? 'filled' : 'outlined'}
                                />
                              );
                            })}
                            {group.nodeIds.length === 0 && (
                              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                {t('nodes.group.noNodesInGroup')}
                              </Typography>
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={group.enabled ? t('common.active') : t('common.disabled')}
                            size="small"
                            color={group.enabled ? 'success' : 'error'}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                            <IconButton size="small" onClick={() => handleEditGroup(group)}>
                              <Edit2 size={16} />
                            </IconButton>
                            <IconButton size="small" color="error" onClick={() => handleDeleteGroup(group.id)}>
                              <Trash2 size={16} />
                            </IconButton>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Node Dialog */}
      <Dialog open={showNodeDialog} onClose={() => setShowNodeDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>
          {editingNode ? t('nodes.editTitle') : t('nodes.createTitle')}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              fullWidth
              label={t('nodes.form.id')}
              value={nodeForm.id}
              onChange={(e) => setNodeForm({ ...nodeForm, id: e.target.value })}
              disabled={!!editingNode}
              helperText={t('nodes.form.idHelper')}
            />
            <TextField
              fullWidth
              label={t('common.name')}
              value={nodeForm.name}
              onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })}
            />
            <TextField
              fullWidth
              label={t('common.description')}
              value={nodeForm.description}
              onChange={(e) => setNodeForm({ ...nodeForm, description: e.target.value })}
              multiline
              rows={2}
            />
            <TextField
              fullWidth
              label={t('nodes.capabilities')}
              value={nodeForm.capabilities}
              onChange={(e) => setNodeForm({ ...nodeForm, capabilities: e.target.value })}
              helperText={t('nodes.capabilitiesHelper')}
              placeholder="chat, embeddings, rerank"
            />
            <TextField
              fullWidth
              label={t('nodes.tags')}
              value={nodeForm.tags}
              onChange={(e) => setNodeForm({ ...nodeForm, tags: e.target.value })}
              helperText={t('nodes.tagsHelper')}
              placeholder="gpu, high-memory, us-west"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={nodeForm.enabled}
                  onChange={(e) => setNodeForm({ ...nodeForm, enabled: e.target.checked })}
                />
              }
              label={t('common.enabled')}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setShowNodeDialog(false)}>{t('common.cancel')}</Button>
          <Button variant="contained" onClick={handleSaveNode}>
            {t('common.save')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Token Dialog */}
      <Dialog open={showTokenDialog} onClose={() => setShowTokenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('nodes.token.title')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {tokenData && (
              <>
                <Alert severity="warning" sx={{ borderRadius: 2 }}>
                  {t('nodes.token.warning')}
                </Alert>
                <TextField fullWidth label={t('nodes.token.nodeId')} value={tokenData.nodeId} disabled />
                <TextField fullWidth label={t('nodes.token.version')} value={tokenData.tokenVersion} disabled />
                <TextField
                  fullWidth
                  label={t('nodes.token.token')}
                  value={tokenData.token}
                  disabled
                  multiline
                  maxRows={4}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton onClick={copyToken} edge="end">
                          <Copy size={18} />
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="contained" onClick={copyToken}>
            {t('common.copy')}
          </Button>
          <Button onClick={() => setShowTokenDialog(false)}>{t('common.close')}</Button>
        </DialogActions>
      </Dialog>

      {/* Node Group Dialog */}
      <Dialog open={showGroupDialog} onClose={() => setShowGroupDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>
          {editingGroup ? t('nodes.group.editTitle') : t('nodes.group.createTitle')}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              fullWidth
              label={t('common.name')}
              value={groupForm.name}
              onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
            />
            <TextField
              fullWidth
              label={t('common.description')}
              value={groupForm.description}
              onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
              multiline
              rows={2}
            />
            <FormControl fullWidth>
              <InputLabel>{t('nodes.group.schedule')}</InputLabel>
              <Select
                value={groupForm.schedule}
                label={t('nodes.group.schedule')}
                onChange={(e) => setGroupForm({ ...groupForm, schedule: e.target.value as any })}
              >
                <MenuItem value="round-robin">{t('nodes.group.scheduleRoundRobin')}</MenuItem>
                <MenuItem value="random">{t('nodes.group.scheduleRandom')}</MenuItem>
                <MenuItem value="priority">{t('nodes.group.schedulePriority')}</MenuItem>
              </Select>
            </FormControl>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {t('nodes.group.selectNodes')}
            </Typography>
            {nodes.length === 0 ? (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('nodes.group.noNodesAvailable')}
              </Typography>
            ) : (
              nodes.map((node) => {
                const selected = groupForm.nodeIds.includes(node.id);
                const connected = !!nodeStatuses[node.id]?.connected;
                return (
                  <Box
                    key={node.id}
                    onClick={() => toggleNodeInGroup(node.id)}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      p: 1.5,
                      borderRadius: 2.5,
                      border: `1px solid ${selected ? theme.palette.primary.main : theme.palette.outlineVariant}`,
                      cursor: 'pointer',
                      backgroundColor: selected ? `${theme.palette.primary.main}14` : 'transparent',
                      '&:hover': { backgroundColor: theme.palette.surfaceContainerHigh },
                    }}
                  >
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {node.name}{' '}
                        <Box component="span" sx={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'text.secondary' }}>
                          {node.id}
                        </Box>
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {connected ? t('nodes.connected') : t('nodes.disconnected')}
                      </Typography>
                    </Box>
                    {selected ? (
                      <CheckCircle size={18} color={theme.palette.success.main} />
                    ) : (
                      <XCircle size={18} color={theme.palette.text.disabled} />
                    )}
                  </Box>
                );
              })
            )}
            <FormControlLabel
              control={
                <Switch
                  checked={groupForm.enabled}
                  onChange={(e) => setGroupForm({ ...groupForm, enabled: e.target.checked })}
                />
              }
              label={t('common.enabled')}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setShowGroupDialog(false)}>{t('common.cancel')}</Button>
          <Button variant="contained" onClick={handleSaveGroup}>
            {t('common.save')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
