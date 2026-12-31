'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, Layers3, Lightbulb, SlidersHorizontal, Stethoscope, Wand2, X } from 'lucide-react';
import { AddToBoardModal } from '@/components/AddToBoardModal';
import { StatusItems } from '@/components/StatusBar';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { boardAnnotationsApi, boardApi, boardViewsApi, filesApi, hypothesesApi, relationshipsApi } from '@/lib/api';
import type { BoardEdgeItem, BoardNodeItem, CampaignFile, CompilerIssue, FileType, InvestigationBoardGroup, InvestigationBoardPinItem, InvestigationBoardViewItem, InvestigationBoardViewKind, InvestigationBoardViewSnapshot } from '@/types';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useAction } from '@/hooks/useAction';
import { useShortcuts } from '@/hooks/useShortcuts';
import { useBoardCanvas } from '@/hooks/useBoardCanvas';
import { plural } from '@/lib/plural';
import { BoardEdgePanel, EDGE_COLORS } from './BoardEdgePanel';
import BoardConnections from './BoardConnections';
import BoardNodeCard from './BoardNodeCard';
import BoardLayers, { WIRES } from './BoardLayers';
import BoardMinimap from './BoardMinimap';
import NodeInspector from './NodeInspector';
import OfficialRelationshipPanel from './OfficialRelationshipPanel';
import { NODE_HEIGHT, NODE_WIDTH } from './boardGeometry';
import HypothesesPanel from './HypothesesPanel';
import BoardToolsMenu, { type BoardPanel } from './BoardToolsMenu';
import InvestigationFiltersPanel, { DEFAULT_INVESTIGATION_FILTERS, type InvestigationFilterState } from './InvestigationFiltersPanel';
import BoardAnnotationsPanel from './BoardAnnotationsPanel';
import BoardViewsPanel from './BoardViewsPanel';
import BoardLayoutPathsPanel from './BoardLayoutPathsPanel';
import { filterBoardEdges, filterBoardNodes, filterOfficialRelationships, filterInvestigationFiles, type BoardInvestigationFilters } from './investigationBoardFilterLogic';
import { computeAutoLayout, type AutoLayoutResult, type BoardNodePosition } from '@/services/investigationBoardLayout';
import { findInvestigationPaths, type InvestigationPathsResult, type PathMode } from '@/services/investigationBoardPaths';
import { computeInvestigativeDiagnostics } from '@/services/investigativeDiagnostics';
import InvestigationDiagnosticsPanel from './InvestigationDiagnosticsPanel';
import { parseContextTargetId } from '../sessoes/sessionContextSelectors';
import styles from './page.module.css';



export default function InvestigationBoardPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const campaignId = params?.id ?? '';
  const requestedViewId = parseContextTargetId(searchParams?.get('viewId'));
  const requestedHypothesisId = parseContextTargetId(searchParams?.get('hypothesisId'));
  const requestedFileId = parseContextTargetId(searchParams?.get('fileId'));

  const [nodes, setNodes] = useState<BoardNodeItem[]>([]);
  const [edges, setEdges] = useState<BoardEdgeItem[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  // Só escondem o que está no quadro; não entram nas vistas salvas.
  const [hiddenTypes, setHiddenTypes] = useState<ReadonlySet<FileType>>(new Set());
  const [hiddenLinks, setHiddenLinks] = useState<ReadonlySet<string>>(new Set());
  const [selectedEdge, setSelectedEdge] = useState<BoardEdgeItem | null>(null);
  // Um painel por vez, para o quadro continuar visível.
  const [activePanel, setActivePanel] = useState<BoardPanel | null>(null);
  const [filters, setFilters] = useState<InvestigationFilterState>(DEFAULT_INVESTIGATION_FILTERS);
  const [investigationFilters, setInvestigationFilters] = useState<BoardInvestigationFilters>({ presence: 'ALL', usedAsEvidence: false, inOpenHypothesis: false, importantRelationship: false });
  const [focusHypothesisId, setFocusHypothesisId] = useState<string | null>(null);
  const [pendingFileFocusId, setPendingFileFocusId] = useState<string | null>(null);
  const [allFiles, setAllFiles] = useState<CampaignFile[]>([]);
  const [officialRelationships, setOfficialRelationships] = useState<Awaited<ReturnType<typeof relationshipsApi.graph>>['edges']>([]);
  const [officialRelationshipFiles, setOfficialRelationshipFiles] = useState<Awaited<ReturnType<typeof relationshipsApi.graph>>['nodes']>([]);
  const [selectedOfficialRelationshipId, setSelectedOfficialRelationshipId] = useState<string | null>(null);
  const [highlightedFileIds, setHighlightedFileIds] = useState<Set<string>>(new Set());
  const [pins, setPins] = useState<InvestigationBoardPinItem[]>([]);
  const [groups, setGroups] = useState<InvestigationBoardGroup[]>([]);
  const [annotationsBusy, setAnnotationsBusy] = useState(false);
  const [views, setViews] = useState<InvestigationBoardViewItem[]>([]);
  const [viewWarnings, setViewWarnings] = useState<string[]>([]);
  const [viewsBusy, setViewsBusy] = useState(false);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [activeViewAnnotationIds, setActiveViewAnnotationIds] = useState<{ pinIds: Set<string>; groupIds: Set<string> } | null>(null);
  const [hypotheses, setHypotheses] = useState<Awaited<ReturnType<typeof hypothesesApi.list>>>([]);
  const [layoutPreview, setLayoutPreview] = useState<{ original: BoardNodePosition[]; proposed: AutoLayoutResult['positions']; cycleNodeIds: string[] } | null>(null);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [layoutError, setLayoutError] = useState('');
  const [pathMode, setPathMode] = useState<PathMode>('OFFICIAL');
  const [pathSourceId, setPathSourceId] = useState('');
  const [pathTargetId, setPathTargetId] = useState('');
  const [pathHypothesisId, setPathHypothesisId] = useState('');
  const [pathResult, setPathResult] = useState<InvestigationPathsResult | null>(null);
  const [selectedPathIndex, setSelectedPathIndex] = useState(0);
  const { toast } = useToast();

  const confirm = useConfirm();
  const run = useAction();
  const dragState = useRef<{ node: BoardNodeItem; startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null);
  const placeNode = useCallback((id: string, x: number, y: number) => setNodes((current) => current.map((node) => node.id === id ? { ...node, x, y } : node)), []);
  const cancelDrag = useCallback(() => {
    const drag = dragState.current;
    dragState.current = null;
    if (drag?.moved) placeNode(drag.node.id, drag.node.x, drag.node.y);
  }, [placeNode]);
  const { attach, wrapRef, worldRef, pan, zoom, panning, setPan, setZoom, zoomBy, fit, onPointerDownCapture, wasDragged } = useBoardCanvas({ onPinch: cancelDrag });
  const handledFileRequest = useRef<string | null>(null);

  async function load() {
    try {
      const data = await boardApi.get(campaignId);
      setNodes(data.nodes);
      setEdges(data.edges);
    } catch (error) {
      toast({ tone: 'error', title: 'Quadro indisponível', message: error instanceof Error ? error.message : 'Não foi possível carregar o quadro.' });
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    Promise.all([
      filesApi.list(campaignId, { scope: filters.scope, sort: 'name', direction: 'asc', withData: true }),
      relationshipsApi.graph(campaignId)
    ]).then(([nextFiles, graph]) => {
      if (cancelled) return;
      setAllFiles(nextFiles);
      setOfficialRelationshipFiles(graph.nodes);
      setOfficialRelationships(graph.edges);
    }).catch(() => {
      if (!cancelled) toast({ tone: 'error', title: 'Camadas indisponíveis', message: 'Não foi possível carregar todas as camadas do quadro.' });
    });
    return () => { cancelled = true; };
  }, [campaignId, filters.scope, toast]);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    boardAnnotationsApi.list(campaignId).then((data) => {
      if (cancelled) return;
      setPins(data.pins);
      setGroups(data.groups);
    }).catch(() => {
      if (!cancelled) toast({ tone: 'error', title: 'Anotações indisponíveis', message: 'Não foi possível carregar pins e agrupamentos.' });
    });
    return () => { cancelled = true; };
  }, [campaignId, toast]);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    boardViewsApi.list(campaignId).then((data) => {
      if (cancelled) return;
      setViews(data.views);
      setViewWarnings(data.warnings);
    }).catch(() => {
      if (!cancelled) toast({ tone: 'error', title: 'Vistas indisponíveis', message: 'Não foi possível carregar as vistas salvas.' });
    });
    return () => { cancelled = true; };
  }, [campaignId, toast]);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    hypothesesApi.list(campaignId).then((data) => {
      if (!cancelled) setHypotheses(data);
    }).catch(() => {
      if (!cancelled) toast({ tone: 'error', title: 'Caminhos indisponíveis', message: 'Não foi possível carregar as hipóteses para o caminho.' });
    });
    return () => { cancelled = true; };
  }, [campaignId, toast]);

  // ---- arrastar cartões ----
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = dragState.current;
      if (!drag) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      // Um toque sempre treme um pouco; só vira arrasto depois de alguns pixels.
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      drag.x = drag.node.x + dx / zoom;
      drag.y = drag.node.y + dy / zoom;
      placeNode(drag.node.id, drag.x, drag.y);
    };
    const onUp = () => {
      const drag = dragState.current;
      dragState.current = null;
      if (!drag?.moved) return;
      void run(() => boardApi.moveNode(drag.node.fileId, drag.x, drag.y), 'A posição não foi salva').then((saved) => {
        if (!saved) placeNode(drag.node.id, drag.node.x, drag.node.y);
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', cancelDrag);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', cancelDrag);
    };
  }, [cancelDrag, placeNode, run, zoom]);

  // ---- nodes ----
  /** Uma coisa selecionada por vez: o painel da direita mostra só ela. */
  function select(target: { node?: string; edge?: BoardEdgeItem; relationship?: string }) {
    setSelectedNodeId(target.node ?? null);
    setSelectedEdge(target.edge ?? null);
    setSelectedOfficialRelationshipId(target.relationship ?? null);
    if (!layoutPreview) setActivePanel(null);
  }

  function startConnection(nodeId: string | null) {
    if (layoutPreview) return;
    setConnectMode(true);
    setConnectSourceId(nodeId);
  }

  function onNodePointerDown(node: BoardNodeItem, event: React.PointerEvent) {
    if (connectMode || layoutPreview || event.button !== 0 || !event.isPrimary) return;
    dragState.current = { node, startX: event.clientX, startY: event.clientY, x: node.x, y: node.y, moved: false };
  }

  function pickForConnection(node: BoardNodeItem) {
    if (!connectSourceId) {
      setConnectSourceId(node.id);
      return;
    }
    setConnectSourceId(null);
    setConnectMode(false);
    if (connectSourceId === node.id) return;
    void run(async () => {
      const edge = await boardApi.createEdge({ campaignId, fromNodeId: connectSourceId, toNodeId: node.id, color: EDGE_COLORS[3] });
      setEdges((prev) => [...prev, edge]);
    }, 'Não foi possível conectar', 'Conexão criada');
  }

  async function removeNode(node: BoardNodeItem) {
    const connected = edges.filter((edge) => edge.fromNodeId === node.id || edge.toNodeId === node.id).length;
    if (connected && !(await confirm({ title: `Tirar “${node.file.name}” do quadro?`, message: `${plural(connected, 'conexão deste cartão também sai', 'conexões deste cartão também saem')}. A ficha continua na Biblioteca.`, confirmLabel: 'Tirar do quadro' }))) return;
    if (!(await run(() => boardApi.removeNode(node.id), 'Não foi possível tirar do quadro'))) return;
    setNodes((current) => current.filter((item) => item.id !== node.id));
    setEdges((current) => current.filter((edge) => edge.fromNodeId !== node.id && edge.toNodeId !== node.id));
  }

  async function handlePickFile(file: CampaignFile) {
    const centerX = (-pan.x + (wrapRef.current?.clientWidth ?? 800) / 2) / zoom - NODE_WIDTH / 2;
    const centerY = (-pan.y + (wrapRef.current?.clientHeight ?? 500) / 2) / zoom - NODE_HEIGHT / 2;
    setShowAddModal(false);
    await run(async () => {
      const node = await boardApi.dropFile(campaignId, file.id, centerX, centerY);
      setNodes((prev) => [...prev.filter((item) => item.id !== node.id), node]);
    }, 'Não foi possível adicionar ao quadro');
  }

  const focusFile = useCallback((fileId: string) => {
    const node = nodes.find((item) => item.fileId === fileId);
    if (!node) {
      toast({ tone: 'info', title: 'Ficha fora do quadro', message: 'Adicione a evidência ao quadro para posicioná-la.' });
      return;
    }
    const width = wrapRef.current?.clientWidth ?? 800;
    const height = wrapRef.current?.clientHeight ?? 500;
    const focusZoom = zoom < 0.7 ? 0.8 : zoom > 1.2 ? 1.2 : zoom;
    setZoom(focusZoom);
    setPan({ x: width / 2 - (node.x + NODE_WIDTH / 2) * focusZoom, y: height / 2 - (node.y + NODE_HEIGHT / 2) * focusZoom });
    setHighlightedFileIds(new Set([fileId]));
    window.setTimeout(() => setHighlightedFileIds(new Set()), 1800);
  }, [nodes, setPan, setZoom, toast, wrapRef, zoom]);

  const addEvidenceToBoard = useCallback(async (fileId: string) => {
    if (nodes.some((node) => node.fileId === fileId)) {
      focusFile(fileId);
      return;
    }
    try {
      const file = await filesApi.get(fileId);
      const centerX = (-pan.x + (wrapRef.current?.clientWidth ?? 800) / 2) / zoom - NODE_WIDTH / 2;
      const centerY = (-pan.y + (wrapRef.current?.clientHeight ?? 500) / 2) / zoom - NODE_HEIGHT / 2;
      const node = await boardApi.dropFile(campaignId, file.id, centerX, centerY);
      setNodes((prev) => [...prev, node]);
      setHighlightedFileIds(new Set([fileId]));
      window.setTimeout(() => setHighlightedFileIds(new Set()), 1800);
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível adicionar', message: 'A ficha não pôde ser adicionada ao quadro.' });
      throw error;
    }
  }, [campaignId, focusFile, nodes, pan.x, pan.y, toast, wrapRef, zoom]);

  const boardFileIds = useMemo(() => new Set(nodes.map((node) => node.fileId)), [nodes]);
  const importantRelationshipFileIds = useMemo(() => new Set(officialRelationships.filter((relationship) => relationship.importance === 'CRITICAL' || relationship.importance === 'IMPORTANT').flatMap((relationship) => [relationship.sourceId, relationship.targetId])), [officialRelationships]);
  const explorationContext = useMemo(() => ({ boardFileIds, hypotheses, importantRelationshipFileIds }), [boardFileIds, hypotheses, importantRelationshipFileIds]);
  const visibleFiles = useMemo(() => filterInvestigationFiles(allFiles, filters, investigationFilters, explorationContext), [allFiles, explorationContext, filters, investigationFilters]);
  const filteredNodes = useMemo(() => filterBoardNodes(nodes, filters, investigationFilters, explorationContext).filter((node) => !hiddenTypes.has(node.file.type)), [filters, hiddenTypes, investigationFilters, nodes, explorationContext]);
  const visibleNodeFileIds = useMemo(() => filters.layers.files ? new Set(filteredNodes.map((node) => node.fileId)) : new Set<string>(), [filters.layers.files, filteredNodes]);
  const filteredEdges = useMemo(() => filterBoardEdges(edges, nodes, visibleNodeFileIds, filters.layers.visualEdges && !hiddenLinks.has(WIRES)), [edges, filters.layers.visualEdges, hiddenLinks, nodes, visibleNodeFileIds]);
  const filteredOfficialRelationships = useMemo(() => filterOfficialRelationships(officialRelationships, visibleNodeFileIds, filters).filter((relationship) => !hiddenLinks.has(relationship.type.id)), [filters, hiddenLinks, officialRelationships, visibleNodeFileIds]);
  const diagnosticIssues = useMemo(() => computeInvestigativeDiagnostics({
    campaignId,
    files: allFiles,
    hypotheses,
    importantRelationships: officialRelationships.filter((relationship) => relationship.importance === 'CRITICAL' || relationship.importance === 'IMPORTANT').map((relationship) => ({
      id: relationship.id,
      fromId: relationship.sourceId,
      toId: relationship.targetId,
      importance: relationship.importance,
      from: officialRelationshipFiles.find((file) => file.id === relationship.sourceId) ?? { id: relationship.sourceId, name: 'Origem' },
      to: officialRelationshipFiles.find((file) => file.id === relationship.targetId) ?? { id: relationship.targetId, name: 'Destino' }
    })),
    activeBoardFileIds: boardFileIds,
    boardPins: pins,
    boardGroups: groups,
    boardViews: views
  }), [allFiles, boardFileIds, campaignId, groups, hypotheses, officialRelationshipFiles, officialRelationships, pins, views]);
  const selectedOfficialRelationship = useMemo(() => filteredOfficialRelationships.find((relationship) => relationship.id === selectedOfficialRelationshipId) ?? null, [filteredOfficialRelationships, selectedOfficialRelationshipId]);
  const hasFocus = highlightedFileIds.size > 0 || Boolean(focusHypothesisId) || Boolean(selectedOfficialRelationshipId);
  const availableTags = useMemo(() => {
    const byId = new Map<string, NonNullable<CampaignFile['tags']>[number]['tag']>();
    for (const file of allFiles) for (const entry of file.tags ?? []) byId.set(entry.tag.id, entry.tag);
    for (const node of nodes) for (const entry of node.file.tags ?? []) byId.set(entry.tag.id, entry.tag);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [allFiles, nodes]);
  const updateFilters = useCallback((next: InvestigationFilterState) => {
    setFilters(next);
  }, []);
  const resetFilters = useCallback(() => {
    setHiddenTypes(new Set());
    setHiddenLinks(new Set());
    setFilters(DEFAULT_INVESTIGATION_FILTERS);
    setInvestigationFilters({ presence: 'ALL', usedAsEvidence: false, inOpenHypothesis: false, importantRelationship: false });
  }, []);
  const highlightHypothesisFiles = useCallback((fileIds: string[]) => {
    setHighlightedFileIds(filters.layers.evidence ? new Set(fileIds.filter((fileId) => visibleNodeFileIds.has(fileId))) : new Set());
  }, [filters.layers.evidence, visibleNodeFileIds]);

  const clearFocus = useCallback(() => {
    setHighlightedFileIds(new Set());
    setFocusHypothesisId(null);
    setSelectedOfficialRelationshipId(null);
    setPendingFileFocusId(null);
    setSelectedNodeId(null);
    setConnectMode(false);
    setConnectSourceId(null);
  }, []);

  const togglePanel = useCallback((panel: BoardPanel) => {
    setSelectedNodeId(null);
    setSelectedEdge(null);
    setSelectedOfficialRelationshipId(null);
    setActivePanel((current) => current === panel ? null : panel);
  }, []);

  const handleDiagnosticAction = useCallback((issue: CompilerIssue) => {
    const entityIds = issue.entityIds ?? [];
    const hypothesisId = entityIds.find((id) => hypotheses.some((hypothesis) => hypothesis.id === id));
    if (hypothesisId || issue.code?.startsWith('HYPOTHESIS_') || issue.code === 'REFUTED_HYPOTHESIS_WITHOUT_CONTRADICTION') {
      setFocusHypothesisId(hypothesisId ?? entityIds[0] ?? null);
      setActivePanel('hypotheses');
      setFilters((current) => ({ ...current, layers: { ...current.layers, hypotheses: true, evidence: true } }));
      return;
    }
    const fileId = issue.code === 'EVIDENCE_FILE_UNAVAILABLE' ? entityIds[1] : issue.fileId ?? entityIds.find((id) => allFiles.some((file) => file.id === id));
    if (fileId && (issue.code === 'EVIDENCE_FILE_UNAVAILABLE' || issue.code === 'CRITICAL_CLUE_WITHOUT_HYPOTHESIS')) {
      setActivePanel('hypotheses');
      focusFile(fileId);
      return;
    }
    if (issue.code === 'BOARD_ANNOTATION_REFERENCE_INVALID') {
      setActivePanel('views');
      return;
    }
    if (issue.code === 'IMPORTANT_RELATIONSHIP_OUTSIDE_ACTIVE_BOARD') {
      const relationship = officialRelationships.find((item) => item.id === entityIds[0]);
      if (relationship) {
        setActivePanel(null);
        setSelectedOfficialRelationshipId(null);
        const present = [relationship.sourceId, relationship.targetId].filter((fileId) => boardFileIds.has(fileId));
        if (present[0]) focusFile(present[0]);
        toast({ tone: 'info', title: 'Relação importante revisada', message: 'Adicione ao quadro a ficha que falta para ver a relação completa.' });
      }
      return;
    }
    if (issue.action?.href) router.push(issue.action.href as never);
  }, [allFiles, boardFileIds, focusFile, hypotheses, officialRelationships, router, toast]);

  useEffect(() => {
    const clearWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearFocus();
    };
    window.addEventListener('keydown', clearWithEscape);
    return () => window.removeEventListener('keydown', clearWithEscape);
  }, [clearFocus]);

  const currentViewSnapshot = useMemo<InvestigationBoardViewSnapshot>(() => ({
    pan,
    zoom,
    filters: { ...filters, tagIds: [...filters.tagIds], layers: { ...filters.layers } },
    pinIds: pins.map((pin) => pin.id),
    groupIds: groups.map((group) => group.id)
  }), [filters, groups, pan, pins, zoom]);

  const pathSegments = useMemo(() => {
    const selectedPath = pathResult?.paths[selectedPathIndex];
    return selectedPath?.segments.map((segment, segmentIndex) => ({ ...segment, key: `${selectedPathIndex}-${segmentIndex}-${segment.fromFileId}-${segment.toFileId}` })) ?? [];
  }, [pathResult, selectedPathIndex]);
  const visiblePathSegments = useMemo(() => pathSegments.filter((segment) => segment.source === 'RELATIONSHIP' ? filters.layers.officialRelationships : filters.layers.evidence), [filters.layers.evidence, filters.layers.officialRelationships, pathSegments]);

  function previewAutoLayout() {
    setLayoutError('');
    try {
      const result = computeAutoLayout({
        nodes: nodes.map((node) => ({ id: node.id, fileId: node.fileId, x: node.x, y: node.y, fileName: node.file.name })),
        relationships: officialRelationships.map((relationship) => ({ sourceId: relationship.sourceId, targetId: relationship.targetId, directional: relationship.type.directional }))
      });
      setLayoutPreview({ original: nodes.map((node) => ({ nodeId: node.id, fileId: node.fileId, x: node.x, y: node.y })), proposed: result.positions, cycleNodeIds: result.cycleNodeIds });
      const proposedById = new Map(result.positions.map((position) => [position.nodeId, position]));
      setNodes((current) => current.map((node) => { const position = proposedById.get(node.id); return position ? { ...node, x: position.x, y: position.y } : node; }));
    } catch (error) {
      setLayoutError(error instanceof Error ? error.message : 'Não foi possível calcular o layout.');
    }
  }

  function cancelAutoLayout() {
    if (!layoutPreview) return;
    const originalById = new Map(layoutPreview.original.map((position) => [position.nodeId, position]));
    setNodes((current) => current.map((node) => { const position = originalById.get(node.id); return position ? { ...node, x: position.x, y: position.y } : node; }));
    setLayoutPreview(null);
    setLayoutError('');
  }

  async function confirmAutoLayout() {
    if (!layoutPreview) return;
    setLayoutBusy(true);
    setLayoutError('');
    try {
      const result = await boardApi.updatePositions(campaignId, layoutPreview.proposed.map(({ fileId, x, y }) => ({ fileId, x, y })));
      const positionsByFileId = new Map(result.positions.map((position) => [position.fileId, position]));
      setNodes((current) => current.map((node) => { const position = positionsByFileId.get(node.fileId); return position ? { ...node, x: position.x, y: position.y } : node; }));
      setLayoutPreview(null);
      toast({ tone: 'success', title: 'Layout aplicado', message: 'As novas posições foram salvas.' });
    } catch (error) {
      setLayoutError(error instanceof Error ? error.message : 'Não foi possível salvar as posições.');
    } finally {
      setLayoutBusy(false);
    }
  }

  function findPath() {
    const hypothesis = hypotheses.find((item) => item.id === pathHypothesisId) ?? null;
    setSelectedPathIndex(0);
    setPathResult(findInvestigationPaths({
      nodeFileIds: nodes.map((node) => node.fileId),
      sourceFileId: pathSourceId,
      targetFileId: pathTargetId,
      mode: pathMode,
      relationships: officialRelationships,
      hypothesis
    }));
  }

  const visiblePins = useMemo(() => activeViewAnnotationIds ? pins.filter((pin) => activeViewAnnotationIds.pinIds.has(pin.id)) : pins, [activeViewAnnotationIds, pins]);
  const visibleGroups = useMemo(() => activeViewAnnotationIds ? groups.filter((group) => activeViewAnnotationIds.groupIds.has(group.id)) : groups, [activeViewAnnotationIds, groups]);

  async function createView(input: { name: string; kind: InvestigationBoardViewKind; description: string | null }) {
    setViewsBusy(true);
    try {
      const view = await boardViewsApi.create(campaignId, { ...input, snapshot: currentViewSnapshot });
      setViews((current) => [...current, view]);
      setActiveViewId(view.id);
      toast({ tone: 'success', title: 'Vista salva', message: 'A configuração atual foi salva sem alterar o quadro.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível salvar a vista', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setViewsBusy(false);
    }
  }

  async function updateView(view: InvestigationBoardViewItem) {
    setViewsBusy(true);
    try {
      const updated = await boardViewsApi.update(view.id, { snapshot: currentViewSnapshot });
      setViews((current) => current.map((item) => item.id === updated.id ? updated : item));
      toast({ tone: 'success', title: 'Vista atualizada', message: 'A vista foi atualizada.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível atualizar a vista', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setViewsBusy(false);
    }
  }

  async function removeView(view: InvestigationBoardViewItem) {
    setViewsBusy(true);
    try {
      await boardViewsApi.remove(view.id);
      setViews((current) => current.filter((item) => item.id !== view.id));
      if (activeViewId === view.id) {
        setActiveViewId(null);
        setActiveViewAnnotationIds(null);
      }
      toast({ tone: 'success', title: 'Vista removida', message: 'A vista foi removida. O quadro não mudou.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível remover a vista', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setViewsBusy(false);
    }
  }

  async function reorderViews(viewIds: string[]) {
    setViewsBusy(true);
    try {
      const data = await boardViewsApi.reorder(campaignId, viewIds);
      setViews(data.views);
      setViewWarnings(data.warnings);
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível ordenar as vistas', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setViewsBusy(false);
    }
  }

  function restoreView(view: InvestigationBoardViewItem) {
    setPan(view.snapshot.pan);
    setZoom(view.snapshot.zoom);
    setFilters(view.snapshot.filters);
    setActiveViewId(view.id);
    setActiveViewAnnotationIds({ pinIds: new Set(view.snapshot.pinIds), groupIds: new Set(view.snapshot.groupIds) });
    setHighlightedFileIds(new Set());
    setFocusHypothesisId(null);
    setPendingFileFocusId(null);
    setSelectedOfficialRelationshipId(null);
    toast({ tone: 'info', title: `Vista restaurada: ${view.name}`, message: 'Só a visualização mudou. O quadro continua igual.' });
  }

  useEffect(() => {
    if (!requestedViewId) return;
    const view = views.find((item) => item.id === requestedViewId);
    if (view) {
      restoreView(view);
      setActivePanel(null);
    }
    // A função restaura apenas estado local e é deliberadamente estável para este pedido de abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedViewId, views]);

  useEffect(() => {
    if (!requestedHypothesisId) return;
    const hypothesis = hypotheses.find((item) => item.id === requestedHypothesisId);
    if (!hypothesis) return;
    setActivePanel('hypotheses');
    setFocusHypothesisId(requestedHypothesisId);
    setPendingFileFocusId(null);
    setFilters((current) => ({ ...current, layers: { ...current.layers, hypotheses: true, evidence: true } }));
    setHighlightedFileIds(new Set(hypothesis.evidence.map((item) => item.fileId)));
    toast({ tone: 'info', title: `Hipótese destacada: ${hypothesis.title}`, message: 'As evidências dela estão destacadas no quadro.' });
  }, [requestedHypothesisId, hypotheses, toast]);

  useEffect(() => {
    if (!requestedFileId) {
      handledFileRequest.current = null;
      return;
    }
    if (handledFileRequest.current === requestedFileId || (nodes.length === 0 && allFiles.length === 0)) return;
    handledFileRequest.current = requestedFileId;
    if (nodes.some((node) => node.fileId === requestedFileId)) {
      setFocusHypothesisId(null);
      setPendingFileFocusId(null);
      focusFile(requestedFileId);
      toast({ tone: 'info', title: 'Ficha focada no quadro', message: 'O foco é temporário e não altera o quadro.' });
      return;
    }
    if (allFiles.some((file) => file.id === requestedFileId)) {
      setFocusHypothesisId(null);
      setPendingFileFocusId(requestedFileId);
      setActivePanel('filters');
      toast({ tone: 'info', title: 'Ficha fora do quadro', message: 'Use “Adicionar ao quadro” para incluí-la.' });
    }
  }, [allFiles, focusFile, nodes, requestedFileId, toast]);

  useEffect(() => {
    if (selectedOfficialRelationshipId && !selectedOfficialRelationship) setSelectedOfficialRelationshipId(null);
  }, [selectedOfficialRelationship, selectedOfficialRelationshipId]);

  useEffect(() => {
    if (!selectedOfficialRelationship) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedOfficialRelationshipId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedOfficialRelationship]);

  // ---- edges ----
  async function createPin(input: { text: string; x: number; y: number; color?: string }) {
    setAnnotationsBusy(true);
    try {
      const pin = await boardAnnotationsApi.createPin(campaignId, input);
      setPins((current) => [...current, pin]);
      toast({ tone: 'success', title: 'Pin criado', message: 'A anotação foi adicionada ao quadro.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível criar o pin', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  async function updatePin(id: string, input: Partial<{ text: string; x: number; y: number; color?: string }>) {
    setAnnotationsBusy(true);
    try {
      const pin = await boardAnnotationsApi.updatePin(id, input);
      setPins((current) => current.map((item) => item.id === id ? pin : item));
      toast({ tone: 'success', title: 'Pin atualizado', message: 'A anotação foi atualizada.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível atualizar o pin', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  async function removePin(id: string) {
    setAnnotationsBusy(true);
    try {
      await boardAnnotationsApi.removePin(id);
      setPins((current) => current.filter((item) => item.id !== id));
      toast({ tone: 'success', title: 'Pin removido', message: 'A anotação foi removida.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível remover o pin', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  async function createGroup(input: { name: string; color?: string; x: number; y: number; width?: number; height?: number; boardNodeIds?: string[] }) {
    setAnnotationsBusy(true);
    try {
      const group = await boardAnnotationsApi.createGroup(campaignId, input);
      setGroups((current) => [...current, group]);
      toast({ tone: 'success', title: 'Grupo criado', message: 'O agrupamento foi adicionado ao quadro.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível criar o grupo', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  async function updateGroup(id: string, input: Partial<{ name: string; color?: string; x: number; y: number; width?: number; height?: number; boardNodeIds?: string[] }>) {
    setAnnotationsBusy(true);
    try {
      const group = await boardAnnotationsApi.updateGroup(id, input);
      setGroups((current) => current.map((item) => item.id === id ? group : item));
      toast({ tone: 'success', title: 'Grupo atualizado', message: 'O agrupamento foi atualizado.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível atualizar o grupo', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  async function removeGroup(id: string) {
    setAnnotationsBusy(true);
    try {
      await boardAnnotationsApi.removeGroup(id);
      setGroups((current) => current.filter((item) => item.id !== id));
      toast({ tone: 'success', title: 'Grupo removido', message: 'O agrupamento foi removido.' });
    } catch (error) {
      toast({ tone: 'error', title: 'Não foi possível remover o grupo', message: error instanceof Error ? error.message : 'Tente novamente.' });
      throw error;
    } finally {
      setAnnotationsBusy(false);
    }
  }

  function openFile(fileId: string) {
    router.push(`/campaigns/${campaignId}/arquivos/${fileId}` as never);
  }

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const linksOfFile = useMemo(() => {
    const count = new Map<string, number>();
    const add = (id: string) => count.set(id, (count.get(id) ?? 0) + 1);
    const fileOf = new Map(nodes.map((node) => [node.id, node.fileId]));
    for (const relationship of officialRelationships) { add(relationship.sourceId); add(relationship.targetId); }
    for (const edge of edges) for (const id of [edge.fromNodeId, edge.toNodeId]) if (fileOf.has(id)) add(fileOf.get(id)!);
    return count;
  }, [edges, nodes, officialRelationships]);
  const fitAll = () => fit(filteredNodes, { width: NODE_WIDTH, height: NODE_HEIGHT });
  // No celular o quadro abre enquadrado; no computador, onde os cartões foram deixados.
  const framed = useRef(false);
  useEffect(() => {
    if (framed.current || nodes.length === 0) return;
    framed.current = true;
    if (window.innerWidth <= 760) fit(nodes, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }, [fit, nodes]);
  const activeView = views.find((view) => view.id === activeViewId);
  const openEdge = selectedEdge && edges.some((edge) => edge.id === selectedEdge.id) ? selectedEdge : null;
  const hasInspector = Boolean(activePanel || selectedNode || openEdge || selectedOfficialRelationship);

  useShortcuts({
    a: () => { if (!layoutPreview) setShowAddModal(true); },
    c: () => startConnection(selectedNodeId),
    f: () => togglePanel('filters'),
    '0': fitAll
  });

  return (
    <div className={styles.page}>
      <PageHeader title="Investigação" actions={<>
        <Button className={styles.wide} variant="secondary" onClick={() => togglePanel('views')} aria-pressed={activePanel === 'views'} disabled={Boolean(layoutPreview)}>{activeView ? `Vista: ${activeView.name}` : 'Vistas'}</Button>
        <BoardToolsMenu
          active={activePanel}
          onSelect={togglePanel}
          items={[
            { panel: 'filters', label: 'Filtros', hint: 'Buscar e mostrar só uma parte', icon: <SlidersHorizontal size={15} />, disabled: Boolean(layoutPreview) },
            { panel: 'hypotheses', label: 'Hipóteses', hint: 'Teorias e as evidências de cada uma', icon: <Lightbulb size={15} />, disabled: Boolean(layoutPreview) },
            { panel: 'annotations', label: 'Anotações', hint: 'Alfinetes e agrupamentos', icon: <Layers3 size={15} />, disabled: Boolean(layoutPreview) },
            { panel: 'views', label: 'Vistas', hint: 'Posições e filtros salvos', icon: <Bookmark size={15} />, badge: activeViewId ? 'ativa' : undefined, disabled: Boolean(layoutPreview) },
            { panel: 'layout', label: 'Organizar', hint: 'Arrumar os cartões e achar caminhos', icon: <Wand2 size={15} /> },
            { panel: 'diagnostics', label: 'Diagnósticos', hint: 'Pontas soltas da investigação', icon: <Stethoscope size={15} />, badge: diagnosticIssues.length ? String(diagnosticIssues.length) : undefined, disabled: Boolean(layoutPreview) }
          ]}
        />
        <Button onClick={() => setShowAddModal(true)} disabled={Boolean(layoutPreview)}>Adicionar <kbd>A</kbd></Button>
      </>} />

      <div className={`${styles.workspace} ${hasInspector ? styles.withInspector : ''}`}>
      <BoardLayers
        nodes={nodes}
        relationships={officialRelationships}
        wireCount={edges.length}
        boardFileIds={boardFileIds}
        hypotheses={hypotheses}
        hiddenTypes={hiddenTypes}
        hiddenLinks={hiddenLinks}
        activeHypothesisId={activePanel === 'hypotheses' ? focusHypothesisId : null}
        onTypes={setHiddenTypes}
        onLinks={setHiddenLinks}
        onHypothesis={(id) => { togglePanel('hypotheses'); setFocusHypothesisId(id); setActivePanel('hypotheses'); }}
        filterButton={<button type="button" onClick={() => togglePanel('filters')} aria-pressed={activePanel === 'filters'} aria-label="Explorar: mostrar filtros e camadas" disabled={Boolean(layoutPreview)}>Filtrar</button>}
      />
      <div
        ref={attach}
        className={`${styles.canvasWrap} ${panning ? styles.canvasWrapPanning : ''} ${connectMode ? styles.canvasWrapConnecting : ''}`}
        onPointerDownCapture={onPointerDownCapture}
      >
        {pendingFileFocusId && allFiles.some((file) => file.id === pendingFileFocusId) && (
          <div className={styles.contextBanner} role="status">
            <div><strong>Esta ficha ainda não está no quadro.</strong></div>
            <button type="button" className={styles.contextBannerAction} onClick={() => void addEvidenceToBoard(pendingFileFocusId).then(() => setPendingFileFocusId(null)).catch(() => undefined)}>Adicionar ao quadro</button>
            <button type="button" className={styles.contextBannerClose} onClick={() => setPendingFileFocusId(null)} aria-label="Dispensar aviso de ficha fora do quadro">Dispensar</button>
          </div>
        )}

        {nodes.length === 0 ? (
          <div className={styles.emptyHint} role="status">
            O quadro está vazio. Adicione o primeiro arquivo e ligue os próximos a ele.
          </div>
        ) : !filters.layers.files ? (
          <div className={styles.emptyHint} role="status">
            A camada de fichas está desligada. Ligue “Fichas” nos filtros para voltar a vê-las.
          </div>
        ) : filteredNodes.length === 0 ? (
          <div className={styles.emptyHint} role="status">
            Nenhuma ficha corresponde aos filtros atuais. <button type="button" className={styles.emptyAction} onClick={resetFilters}>Limpar filtros</button>
          </div>
        ) : null}

        <div ref={worldRef} className={styles.world} style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
          {filters.layers.annotations && visibleGroups.map((group) => <div key={group.id} className={styles.boardGroup} style={{ left: group.x, top: group.y, width: group.width, height: group.height, color: group.color, borderColor: group.color, backgroundColor: `${group.color}18` }} role="note" aria-label={`Agrupamento ${group.name}, ${group.items.length} fichas`}><strong>{group.name}</strong><small>{group.items.length} ficha{group.items.length === 1 ? '' : 's'}</small></div>)}
          {filters.layers.annotations && visiblePins.map((pin) => <div key={pin.id} className={styles.boardPin} style={{ left: pin.x, top: pin.y, background: pin.color }} role="note" aria-label={`Pin: ${pin.text}`} title={pin.text}><span>•</span></div>)}
          <BoardConnections
            nodes={nodes}
            edges={edges}
            visibleEdges={filteredEdges}
            relationships={filters.layers.officialRelationships ? filteredOfficialRelationships : []}
            pathSegments={visiblePathSegments}
            selectedRelationshipId={selectedOfficialRelationshipId}
            onSelectEdge={(edge) => select({ edge })}
            onSelectRelationship={(relationship) => select({ relationship })}
          />

          {filters.layers.files && filteredNodes.map((node) => (
            <BoardNodeCard
              key={node.id}
              node={node}
              connecting={connectMode}
              isSource={connectSourceId === node.id}
              highlighted={highlightedFileIds.has(node.fileId)}
              selected={selectedNodeId === node.id}
              links={linksOfFile.get(node.fileId) ?? 0}
              canRemove={!layoutPreview}
              onPointerDown={(event) => onNodePointerDown(node, event)}
              onClick={(event) => { if (wasDragged(event)) return; if (connectMode) pickForConnection(node); else select({ node: node.id }); }}
              onActivate={() => connectMode ? pickForConnection(node) : openFile(node.fileId)}
              onOpen={() => { if (!connectMode) openFile(node.fileId); }}
              onRemove={() => void removeNode(node)}
            />
          ))}
        </div>

        {connectMode && <div className={styles.modeHint} role="status">{connectSourceId ? 'Escolha o segundo cartão' : 'Escolha o primeiro cartão'} <button type="button" onClick={() => { setConnectMode(false); setConnectSourceId(null); }}>Cancelar</button></div>}
        <div className={styles.zoomBar}>
          <button type="button" onClick={() => zoomBy(-0.1)} aria-label="Diminuir zoom">−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => zoomBy(0.1)} aria-label="Aumentar zoom">+</button>
          <button type="button" onClick={fitAll}>Ver tudo <kbd>0</kbd></button>
          <button type="button" aria-pressed={connectMode} onClick={() => connectMode ? (setConnectMode(false), setConnectSourceId(null)) : startConnection(null)} disabled={Boolean(layoutPreview)}>Conectar <kbd>C</kbd></button>
          {hasFocus && <button type="button" onClick={clearFocus} aria-label="Limpar foco e destaques">Limpar foco</button>}
        </div>
        <BoardMinimap nodes={filteredNodes} pan={pan} zoom={zoom} area={wrapRef.current} onMove={setPan} />
      </div>

      {hasInspector && <div className={styles.inspector}>
        <button type="button" className={styles.inspectorClose} onClick={() => { if (layoutPreview) cancelAutoLayout(); setActivePanel(null); clearFocus(); setSelectedEdge(null); }} aria-label="Fechar painel"><X size={16} /></button>
        {selectedNode && !activePanel && (
          <NodeInspector
            campaignId={campaignId}
            node={selectedNode}
            file={allFiles.find((file) => file.id === selectedNode.fileId) ?? selectedNode.file}
            nodes={nodes}
            edges={edges}
            relationships={officialRelationships}
            hypotheses={hypotheses}
            onAccessChanged={(patch) => setAllFiles((current) => current.map((file) => file.id === selectedNode.fileId ? { ...file, ...patch } : file))}
            onConnect={() => startConnection(selectedNode.id)}
            onFocusFile={(fileId) => { focusFile(fileId); const target = nodes.find((node) => node.fileId === fileId); if (target) select({ node: target.id }); }}
            onRemove={() => void removeNode(selectedNode)}
          />
        )}

        {activePanel === 'filters' && (
          <InvestigationFiltersPanel
            filters={filters}
            investigationFilters={investigationFilters}
            files={allFiles}
            visibleFiles={visibleFiles}
            boardFileIds={boardFileIds}
            tags={availableTags}
            visibleNodeCount={visibleNodeFileIds.size}
            officialRelationshipCount={officialRelationships.length}
            filteredOfficialRelationshipCount={filteredOfficialRelationships.length}
            onChange={updateFilters}
            onInvestigationChange={setInvestigationFilters}
            onReset={resetFilters}
            onFocusFile={focusFile}
            onAddToBoard={addEvidenceToBoard}
            onOpenFile={openFile}
          />
        )}

        {activePanel === 'annotations' && (
          <BoardAnnotationsPanel
            pins={pins}
            groups={groups}
            nodes={nodes}
            busy={annotationsBusy}
            onCreatePin={createPin}
            onUpdatePin={updatePin}
            onRemovePin={removePin}
            onCreateGroup={createGroup}
            onUpdateGroup={updateGroup}
            onRemoveGroup={removeGroup}
          />
        )}

        {activePanel === 'layout' && (
          <BoardLayoutPathsPanel
            nodes={nodes}
            files={allFiles}
            hypotheses={hypotheses}
            preview={layoutPreview}
            layoutBusy={layoutBusy}
            layoutError={layoutError}
            pathMode={pathMode}
            sourceFileId={pathSourceId}
            targetFileId={pathTargetId}
            hypothesisId={pathHypothesisId}
            pathResult={pathResult}
            selectedPathIndex={selectedPathIndex}
            onPreviewLayout={previewAutoLayout}
            onCancelLayout={cancelAutoLayout}
            onConfirmLayout={() => void confirmAutoLayout()}
            onPathModeChange={(mode) => { setPathMode(mode); setSelectedPathIndex(0); setPathResult(null); }}
            onSourceChange={(fileId) => { setPathSourceId(fileId); setSelectedPathIndex(0); setPathResult(null); }}
            onTargetChange={(fileId) => { setPathTargetId(fileId); setSelectedPathIndex(0); setPathResult(null); }}
            onHypothesisChange={(hypothesisId) => { setPathHypothesisId(hypothesisId); setSelectedPathIndex(0); setPathResult(null); }}
            onFindPath={findPath}
            onSelectPath={(pathIndex) => setSelectedPathIndex(pathIndex)}
            onClose={() => setActivePanel(null)}
          />
        )}

        {activePanel === 'views' && (
          <BoardViewsPanel
            views={views}
            warnings={viewWarnings}
            busy={viewsBusy}
            currentSnapshot={currentViewSnapshot}
            onCreate={createView}
            onUpdateCurrent={updateView}
            onRemove={removeView}
            onReorder={reorderViews}
            onRestore={restoreView}
          />
        )}

        {activePanel === 'hypotheses' && (
          <HypothesesPanel
            campaignId={campaignId}
            boardFileIds={boardFileIds}
            focusHypothesisId={focusHypothesisId}
            statusFilter={filters.hypothesisStatus}
            evidenceStanceFilter={filters.evidenceStance}
            onStatusFilterChange={(value) => setFilters((current) => ({ ...current, hypothesisStatus: value }))}
            onEvidenceStanceFilterChange={(value) => setFilters((current) => ({ ...current, evidenceStance: value }))}
            onFocusFile={focusFile}
            onAddToBoard={addEvidenceToBoard}
            onHighlightFiles={highlightHypothesisFiles}
          />
        )}

        <InvestigationDiagnosticsPanel
          issues={diagnosticIssues}
          isOpen={activePanel === 'diagnostics'}
          onClose={() => setActivePanel(null)}
          onAction={handleDiagnosticAction}
        />

        {selectedOfficialRelationship && (
          <OfficialRelationshipPanel campaignId={campaignId} relationship={selectedOfficialRelationship} nodes={nodes} onClose={() => setSelectedOfficialRelationshipId(null)} />
        )}

        {openEdge && (
          <BoardEdgePanel
            key={openEdge.id}
            edge={openEdge}
            onChange={(updated) => setEdges((current) => current.map((edge) => edge.id === updated.id ? updated : edge))}
            onRemoved={(id) => { setEdges((current) => current.filter((edge) => edge.id !== id)); setSelectedEdge(null); }}
            onClose={() => setSelectedEdge(null)}
          />
        )}
      </div>}
      </div>

      <StatusItems>
        <span>{plural(visibleNodeFileIds.size, 'cartão', 'cartões')} de {nodes.length}</span>
        <span>{plural(filteredOfficialRelationships.length + filteredEdges.length, 'ligação visível', 'ligações visíveis')}</span>
        <span><kbd>A</kbd> adicionar</span><span><kbd>C</kbd> conectar</span><span><kbd>F</kbd> filtrar</span>
      </StatusItems>

      {showAddModal && (
        <AddToBoardModal
          campaignId={campaignId}
          excludeFileIds={[...boardFileIds]}
          onClose={() => setShowAddModal(false)}
          onPick={handlePickFile}
        />
      )}
    </div>
  );
}
