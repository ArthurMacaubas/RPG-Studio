'use client';

import { useState } from 'react';
import { campaignHealthApi } from '@/lib/api';
import type { CampaignHealth } from '@/types';
import { plural } from '@/lib/plural';
import styles from './CampaignHealthWidget.module.css';

const SEVERITY = { error: 'erro', warning: 'aviso', suggestion: 'sugestão' } as const;

export function CampaignHealthWidget({ campaignId, health }: { campaignId: string; health: CampaignHealth }) {
  const [currentHealth, setCurrentHealth] = useState(health);
  const [showAll, setShowAll] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const allIssues = [...currentHealth.errors, ...currentHealth.warnings, ...currentHealth.suggestions];
  const visibleIssues = showAll ? allIssues : allIssues.slice(0, 3);
  const simulation = currentHealth.simulation;

  async function runSimulation() {
    setIsSimulating(true);
    setSimulationError(null);
    try {
      setCurrentHealth(await campaignHealthApi.simulate(campaignId));
    } catch (error) {
      setSimulationError(error instanceof Error ? error.message : 'Não foi possível executar a simulação.');
    } finally {
      setIsSimulating(false);
    }
  }

  const tone = currentHealth.errors.length ? styles.error : currentHealth.warnings.length ? styles.warning : styles.good;

  return (
    <>
      <div className={styles.summary}>
        <span>Saúde da campanha <b className={tone}>{currentHealth.score}%</b></span>
        <button type="button" onClick={runSimulation} disabled={isSimulating}>{isSimulating ? 'Verificando' : 'Verificar caminhos'}</button>
      </div>

      {simulation && (
        <div className={styles.simulation} role="status">
          <b className={simulation.official.valid ? styles.good : styles.error}>{simulation.official.valid ? 'Caminho oficial encontrado' : 'Caminho oficial bloqueado'}</b>
          <span>{simulation.official.pathsTruncated ? 'Mais de ' : ''}{plural(simulation.official.paths.length, 'caminho válido', 'caminhos válidos')}, {plural(simulation.official.deadEnds.length, 'beco sem saída', 'becos sem saída')}</span>
          {simulation.official.paths[0] && <span>{simulation.official.paths[0].fileNames.join(' › ')}</span>}
        </div>
      )}
      {simulationError && <p className={styles.error} role="alert">{simulationError}</p>}

      {allIssues.length === 0 && <p className={styles.clean}>Nenhum problema encontrado.</p>}
      {visibleIssues.map((issue) => (
        <details key={issue.id} className={styles.issue}>
          <summary>{issue.message}<b className={styles[issue.severity]}>{SEVERITY[issue.severity]}</b></summary>
          <div>
            {issue.explanation && <p>{issue.explanation}</p>}
            {issue.rule && <p>{issue.rule}</p>}
            {issue.action && <a href={issue.action.href}>{issue.action.label}</a>}
          </div>
        </details>
      ))}
      {allIssues.length > 3 && <button type="button" className={styles.more} onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>{showAll ? 'Mostrar menos' : `Ver todos os ${allIssues.length}`}</button>}
    </>
  );
}
