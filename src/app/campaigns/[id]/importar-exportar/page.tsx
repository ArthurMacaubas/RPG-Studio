'use client';

import { useParams, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import Link from 'next/link';
import { transferApi } from '@/lib/api';
import type { CampaignExportDocument, CampaignImportDryRun, CampaignImportIdentityMode, CampaignTransferValidation } from '@/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import rows from '@/components/ui/Rows.module.css';
import fields from '@/components/formFields.module.css';
import styles from './page.module.css';

const EXPORT_OPTIONS = [
  { format: 'json' as const, label: 'JSON oficial', detail: 'Formato editável e compatível com importação.' },
  { format: 'backup' as const, label: 'Backup completo', detail: 'Cópia integral da campanha, incluindo metadados.' },
  { format: 'markdown' as const, label: 'Markdown', detail: 'Conteúdo legível para documentação e versionamento.' },
  { format: 'pdf' as const, label: 'PDF', detail: 'Relatório pronto para leitura e compartilhamento.' },
  { format: 'visual' as const, label: 'Caderno visual', detail: 'HTML estilizado, navegável e pronto para imprimir.' }
];

export default function ImportarExportarPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const campaignId = params?.id ?? '';
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [sourceDocument, setSourceDocument] = useState<unknown>(null);
  const [document, setDocument] = useState<CampaignExportDocument | null>(null);
  const [validation, setValidation] = useState<CampaignTransferValidation | null>(null);
  const [dryRun, setDryRun] = useState<CampaignImportDryRun | null>(null);
  const [identityMode, setIdentityMode] = useState<CampaignImportIdentityMode>('REMAP');
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function runDryRun(source: unknown, mode: CampaignImportIdentityMode) {
    setReading(true);
    setError('');
    setMessage('');
    try {
      const result = await transferApi.validate(source, mode);
      setDryRun(result);
      setValidation(result.validation);
      if (result.canImport) setDocument(source as CampaignExportDocument);
      else setDocument(null);
    } catch (cause) {
      setValidation(null);
      setDryRun(null);
      setDocument(null);
      setError(cause instanceof Error ? cause.message : 'Não foi possível conferir o arquivo.');
    } finally {
      setReading(false);
    }
  }

  async function readFile(file: File) {
    setFileName(file.name);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      setSourceDocument(parsed);
      await runDryRun(parsed, identityMode);
    } catch (cause) {
      setValidation(null);
      setDryRun(null);
      setDocument(null);
      setError(cause instanceof Error ? cause.message : 'Não foi possível ler o arquivo JSON.');
    }
  }

  function changeIdentityMode(mode: CampaignImportIdentityMode) {
    setIdentityMode(mode);
    if (sourceDocument) void runDryRun(sourceDocument, mode);
  }

  async function importCampaign() {
    if (!document || !validation?.valid) return;
    setImporting(true);
    setError('');
    try {
      const result = await transferApi.import(document, identityMode);
      setMessage(`Campanha importada com ${result.validation.summary.files} arquivos. Redirecionando...`);
      window.setTimeout(() => router.push(`/campaigns/${result.campaign.id}`), 700);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível importar a campanha.');
    } finally {
      setImporting(false);
    }
  }

  function clearImport() {
    setFileName('');
    setSourceDocument(null);
    setDocument(null);
    setValidation(null);
    setDryRun(null);
    setError('');
    setMessage('');
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div>
      <PageHeader title="Importar e exportar" />
      <div className={styles.columns}>
      <Panel title="Exportar esta campanha">
        <ul className={rows.rows}>
          {EXPORT_OPTIONS.map(({ format, label, detail }) => (
            <li key={format} className={rows.row}><span className={rows.main}><strong>{label}</strong><small>{detail}</small></span><a href={transferApi.exportUrl(campaignId, format)} className={styles.download} aria-label={`Baixar ${label}`} download>Baixar</a></li>
          ))}
        </ul>
      </Panel>

      <Panel title="Criar campanha a partir de um arquivo">
        <p className={styles.muted}>O arquivo é conferido primeiro. Nada é criado até você confirmar.</p>
        <label className={styles.dropzone}>
          <input ref={inputRef} type="file" accept="application/json,.json" onChange={(event) => event.target.files?.[0] && readFile(event.target.files[0])} />
          <strong>{reading ? 'Conferindo o arquivo' : 'Escolher arquivo JSON'}</strong>
          <span>Exportado daqui ou escrito no <Link href={`/campaigns/${campaignId}/documentacao-json` as never}>mesmo formato</Link></span>
        </label>
        <div className={fields.field}><label className={fields.label} htmlFor="identity-mode">Identificadores (na dúvida, deixe como está)</label><select id="identity-mode" className={fields.select} value={identityMode} disabled={reading || importing} onChange={(event) => changeIdentityMode(event.target.value as CampaignImportIdentityMode)}><option value="REMAP">Criar novos</option><option value="PRESERVE_WHEN_AVAILABLE">Manter os originais quando possível</option></select></div>

        {fileName && (
          <div className={styles.selectedFile}>
            <span>{fileName}</span>
            <button type="button" className={rows.icon} onClick={clearImport} aria-label="Limpar arquivo"><X size={14} /></button>
          </div>
        )}

        {error && <p className={styles.error} role="alert">{error}</p>}
        {message && <p className={styles.success} role="status">{message}</p>}

        {validation && (
          <div className={`${styles.validation} ${validation.valid ? styles.validationOk : styles.validationError}`}>
            <div className={styles.validationHeader}>
              <strong>{validation.valid ? 'Arquivo pronto para importar' : 'O arquivo precisa de ajustes'}</strong>
            </div>
            <div className={styles.summaryGrid}>
              <span><b>{validation.summary.files}</b> arquivos</span>
              <span><b>{validation.summary.tags}</b> etiquetas</span>
              <span><b>{validation.summary.relationships}</b> relacionamentos</span>
              <span><b>{validation.summary.sessions}</b> sessões</span>
              <span><b>{validation.summary.timelineEvents}</b> eventos</span>
              <span><b>{validation.summary.boardNodes}</b> itens no quadro</span>
            </div>
            {dryRun && <div className={styles.importPlan}>
              <div><strong>Identificadores</strong><span>{dryRun.identityPlan.strategy === 'REMAP_ALL' ? 'A nova campanha recebe identificadores novos.' : 'Os originais são mantidos; os que já existem são trocados.'}</span></div>
              <small>{dryRun.identityPlan.files} arquivos, {dryRun.identityPlan.tags} etiquetas, {dryRun.identityPlan.relationshipTypes} tipos, {dryRun.identityPlan.relationships} relações, {dryRun.identityPlan.customSystemEntities} itens de sistema personalizado</small>
            </div>}
            {validation.errors.length > 0 && (
              <div className={styles.issueBlock}>
                <strong>Erros encontrados</strong>
                {(validation.issues?.length ? validation.issues : validation.errors.map((message) => ({ path: 'document', rule: 'validation', message }))).map((item, index) => <div key={`${item.path}-${item.rule}-${index}`}><code>{item.path}</code><span>{item.message}</span><small>Regra: {item.rule}</small></div>)}
              </div>
            )}
            {validation.warnings.length > 0 && (
              <div className={styles.warningBlock}>
                <strong>Avisos</strong>
                {validation.warnings.map((item, index) => <div key={`${item}-${index}`}>{item}</div>)}
              </div>
            )}
            {dryRun?.canImport && document && (
              <Button onClick={importCampaign} loading={importing}>Criar campanha</Button>
            )}
          </div>
        )}
      </Panel>
      </div>
    </div>
  );
}
